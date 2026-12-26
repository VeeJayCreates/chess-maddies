import {
  otherColor,
  parseUci,
  StandardGame,
  type ClientMessage,
  type Color,
  type RoomView,
  type SavedGame,
  type SideChoice,
} from '@chess/core';

/** The creator sits in seat 0 and the guest in seat 1. Colours swap on a rematch; seats don't. */
export type Seat = 0 | 1;
export const other = (s: Seat): Seat => (s === 0 ? 1 : 0);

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

  static create(code: string, player: string, side: SideChoice, now: number, random: number, t: Timeouts) {
    const color = side === 'random' ? (random < 0.5 ? 'w' : 'b') : side;
    return new Room(
      {
        code,
        createdAt: now,
        players: [player, null],
        whiteSeat: color === 'w' ? 0 : 1,
        gameNumber: 1,
        game: new StandardGame().save(),
        drawOffer: null,
        offeredAt: [-1, -1],
        rematch: [false, false],
        awaySince: [now, now],
        lastActivity: now,
        endedAt: null,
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
  join(player: string, now: number): Seat | 'full' {
    const seat = this.seatOf(player);
    if (seat !== null) return seat;
    if (this.data.players[1] !== null) return 'full';
    this.data.players[1] = player;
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
    }
    return 'changed';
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
    };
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
    } satisfies Partial<RoomData>);
    this.startClocks(now);
  }
}
