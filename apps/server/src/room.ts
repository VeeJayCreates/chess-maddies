import {
  otherColor,
  parseUci,
  StandardGame,
  type ClientMessage,
  type Color,
  type PlayerCard,
  type RoomView,
  type SavedGame,
  type SideChoice,
} from '@chess/core';
import type { FinishedGame, RecordedGame } from './accounts/results';

/** The creator sits in seat 0 and the guest in seat 1. Colours swap on a rematch; seats don't. */
export type Seat = 0 | 1;
export const other = (s: Seat): Seat => (s === 0 ? 1 : 0);

export interface Account extends PlayerCard {
  id: string;
}

export interface Timeouts {
  /** How long an invitation stays open. */
  waitingMs: number;
  /** How long an unfinished game survives with no moves. */
  idleMs: number;
  /** How long a finished game stays around for a rematch. */
  keepMs: number;
  /** How long an opponent must be gone before the win can be claimed. */
  claimMs: number;
}

export interface RoomData {
  code: string;
  createdAt: number;
  /** Hashes of the players' keys. The keys themselves are never stored. */
  players: [string, string | null];
  accounts: [Account | null, Account | null];
  /** What the creator asked for. It only counts if both players are signed in. */
  rated: boolean;
  whiteSeat: Seat;
  gameNumber: number;
  game: SavedGame;
  drawOffer: Seat | null;
  /** Move count at each seat's last draw offer: one offer per position. */
  offeredAt: [number, number];
  rematch: [boolean, boolean];
  /** When each seat lost its connection, or null while connected. */
  awaySince: [number | null, number | null];
  lastActivity: number;
  endedAt: number | null;
  /** Finished games not yet in the database. */
  outbox: FinishedGame[];
  recorded: RecordedGame | null;
}

export type Outcome = 'changed' | 'ignored' | 'closed' | { rejected: string };

/**
 * The rules of a room: seats, turns, draw offers, rematches and time limits. It knows nothing
 * about sockets or storage, and is told the time, so every rule can be tested directly.
 */
export class Room {
  private game: StandardGame;

  constructor(
    readonly data: RoomData,
    private readonly timeouts: Timeouts,
  ) {
    const game = StandardGame.restore(data.game);
    if (!game) throw new Error(`Room ${data.code} holds a damaged game`);
    this.game = game;
  }

  static create(
    code: string,
    player: string,
    account: Account | null,
    options: { side: SideChoice; rated: boolean },
    now: number,
    random: number,
    t: Timeouts,
  ) {
    const { side, rated } = options;
    const color = side === 'random' ? (random < 0.5 ? 'w' : 'b') : side;
    return new Room(
      {
        code,
        createdAt: now,
        players: [player, null],
        accounts: [account, null],
        rated: rated && account !== null,
        whiteSeat: color === 'w' ? 0 : 1,
        gameNumber: 1,
        game: new StandardGame().save(),
        drawOffer: null,
        offeredAt: [-1, -1],
        rematch: [false, false],
        awaySince: [now, now],
        lastActivity: now,
        endedAt: null,
        outbox: [],
        recorded: null,
      },
      t,
    );
  }

  seatOf(player: string): Seat | null {
    if (player === this.data.players[0]) return 0;
    if (player === this.data.players[1]) return 1;
    return null;
  }

  /** Takes the free seat. Someone already in the room keeps the seat they have. */
  join(player: string, account: Account | null, now: number): Seat | 'full' {
    const seat = this.seatOf(player);
    if (seat !== null) return seat;
    if (this.data.players[1] !== null) return 'full';
    this.data.players[1] = player;
    this.data.accounts[1] = account;
    this.startClocks(now);
    return 1;
  }

  setOnline(seat: Seat, online: boolean, now: number): boolean {
    const away = this.data.awaySince[seat] !== null;
    if (away === !online) return false;
    this.data.awaySince[seat] = online ? null : now;
    return true;
  }

  handle(seat: Seat, message: ClientMessage, now: number): Outcome {
    if (message.t === 'cancel') return this.started ? { rejected: 'started' } : 'closed';
    if (message.t === 'check') return 'ignored';
    if (!this.started) return { rejected: 'waiting' };
    // Meant for an earlier game, for example a resignation that crossed with a rematch.
    if (message.game !== this.data.gameNumber) return { rejected: 'old-game' };

    const color = this.colorOf(seat);
    const over = this.game.result().over;
    if (message.t === 'rematch') {
      if (!over) return { rejected: 'not-over' };
      if (this.data.rematch[seat]) return 'ignored';
      this.data.rematch[seat] = true;
      if (this.data.rematch[other(seat)]) this.startRematch(now);
      return 'changed';
    }
    if (over) return { rejected: 'over' };

    switch (message.t) {
      case 'move': {
        if (message.ply !== this.game.moveCount) return { rejected: 'out-of-date' };
        if (this.game.turn !== color) return { rejected: 'not-your-turn' };
        const move = parseUci(message.uci);
        if (!move || !this.game.move(move)) return { rejected: 'illegal' };
        this.data.drawOffer = null;
        break;
      }
      case 'resign':
        this.game.resign(color);
        break;
      case 'claim': {
        const since = this.data.awaySince[other(seat)];
        if (since === null || now - since < this.timeouts.claimMs) return { rejected: 'too-early' };
        this.game.abandon(otherColor(color));
        break;
      }
      case 'draw':
        if (message.action === 'offer') {
          if (this.data.drawOffer === other(seat)) this.game.agreeDraw();
          else if (this.data.offeredAt[seat] === this.game.moveCount) return { rejected: 'already-offered' };
          else {
            this.data.drawOffer = seat;
            this.data.offeredAt[seat] = this.game.moveCount;
          }
        } else {
          if (this.data.drawOffer !== other(seat)) return { rejected: 'no-offer' };
          this.data.drawOffer = null;
          if (message.action === 'accept') this.game.agreeDraw();
        }
        break;
    }
    this.data.game = this.game.save();
    this.data.lastActivity = now;
    if (this.game.result().over) {
      this.data.endedAt = now;
      this.data.drawOffer = null;
      this.queueRecord(now);
    }
    return 'changed';
  }

  /** Notes that a game is safely in the database, and how it moved the ratings. */
  recorded(id: string, result: RecordedGame) {
    const d = this.data;
    const game = d.outbox.find((g) => g.id === id);
    d.outbox = d.outbox.filter((g) => g.id !== id);
    if (!game) return;
    for (const account of d.accounts) {
      const change = account?.id === game.white ? result.white : account?.id === game.black ? result.black : null;
      if (account && change) account.rating = change.after;
    }
    // A rematch may have started while this was being saved.
    if (game.id === this.gameId()) d.recorded = result;
  }

  /** When the room should be thrown away if nothing else happens. */
  expiresAt(): number {
    const t = this.timeouts;
    if (!this.started) return this.data.createdAt + t.waitingMs;
    if (this.data.endedAt !== null) return this.data.endedAt + t.keepMs;
    return this.data.lastActivity + t.idleMs;
  }

  view(seat: Seat, now: number): RoomView {
    const d = this.data;
    const them = other(seat);
    const since = d.awaySince[them];
    const playing = this.started && d.endedAt === null;
    const [mine, theirs] = this.colorOf(seat) === 'w' ? [d.recorded?.white, d.recorded?.black] : [d.recorded?.black, d.recorded?.white];
    return {
      code: d.code,
      game: d.gameNumber,
      you: this.colorOf(seat),
      moves: d.game.moves,
      declared: d.game.declared,
      opponent: !this.started ? 'waiting' : since === null ? 'online' : 'away',
      claimInMs: playing && since !== null ? Math.max(0, since + this.timeouts.claimMs - now) : null,
      drawOffer: d.drawOffer === null ? null : d.drawOffer === seat ? 'you' : 'opponent',
      drawOffered: d.offeredAt[seat] === this.game.moveCount,
      rematch: { you: d.rematch[seat], opponent: d.rematch[them] },
      players: { you: card(d.accounts[seat]), opponent: card(d.accounts[them]) },
      rated: this.started ? this.isRated() : d.rated,
      ratingChange: mine && theirs ? { you: mine, opponent: theirs } : null,
      unrated: d.recorded?.unrated ?? null,
    };
  }

  private isRated() {
    const [a, b] = this.data.accounts;
    return this.data.rated && a !== null && b !== null && a.id !== b.id;
  }

  /** Codes are reused in time, so the room's birthday is part of the name. */
  private gameId() {
    return `${this.data.code}-${this.data.createdAt.toString(36)}-${this.data.gameNumber}`;
  }

  private queueRecord(now: number) {
    const { accounts, whiteSeat } = this.data;
    const result = this.game.result();
    if (!result.over || (!accounts[0] && !accounts[1])) return;
    this.data.outbox.push({
      id: this.gameId(),
      mode: 'standard',
      white: accounts[whiteSeat]?.id ?? null,
      black: accounts[other(whiteSeat)]?.id ?? null,
      winner: result.winner,
      reason: result.reason,
      moves: this.game.uciMoves,
      rated: this.isRated(),
      endedAt: now,
    });
  }

  private get started() {
    return this.data.players[1] !== null;
  }

  private colorOf(seat: Seat): Color {
    return seat === this.data.whiteSeat ? 'w' : 'b';
  }

  /** Time spent away before a game began must not count towards losing it. */
  private startClocks(now: number) {
    this.data.lastActivity = now;
    this.data.awaySince = [
      this.data.awaySince[0] === null ? null : now,
      this.data.awaySince[1] === null ? null : now,
    ];
  }

  private startRematch(now: number) {
    this.game = new StandardGame();
    Object.assign(this.data, {
      whiteSeat: other(this.data.whiteSeat),
      gameNumber: this.data.gameNumber + 1,
      game: this.game.save(),
      drawOffer: null,
      offeredAt: [-1, -1],
      rematch: [false, false],
      endedAt: null,
      recorded: null,
    } satisfies Partial<RoomData>);
    this.startClocks(now);
  }
}

const card = (a: Account | null): PlayerCard | null => a && { name: a.name, avatar: a.avatar, rating: a.rating };
