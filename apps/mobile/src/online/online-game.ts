import {
  CLOSE,
  SOCKET_PROTOCOL,
  StandardGame,
  STANDARD_START_FEN,
  toUci,
  type ClientMessage,
  type GameSnapshot,
  type MoveInput,
  type RoomView,
  type ServerMessage,
} from '@chess/core';

export interface OnlineState {
  connection: 'connecting' | 'online' | 'reconnecting' | 'closed';
  /** Why it closed for good. */
  closed: 'gone' | 'replaced' | 'not-yours' | null;
  /** Null until the server has answered once. */
  room: RoomView | null;
  snapshot: GameSnapshot;
  /** When the win can be claimed, by this device's clock. */
  claimAt: number | null;
  /** A move is on the board here but the server hasn't confirmed it yet. */
  sending: boolean;
}

export interface OnlineOptions {
  pingMs?: number;
  pongMs?: number;
  retryMs?: number[];
}

const RETRY_MS = [300, 1000, 2000, 4000, 8000];

/**
 * This device's side of an online game. The server decides everything; this shows its latest
 * answer, plus your own move straight away so the board feels instant. It reconnects by itself
 * and resends a move that was cut off.
 */
export class OnlineGame {
  private listeners = new Set<() => void>();
  private state: OnlineState;
  private socket: WebSocket | null = null;
  private game = new StandardGame();
  private pending: { game: number; ply: number; uci: string } | null = null;
  private attempts = 0;
  private pings = 0;
  private stopped = true;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private pingTimer: ReturnType<typeof setInterval> | undefined;
  private pongTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    server: string,
    code: string,
    private readonly key: string,
    private readonly options: OnlineOptions = {},
  ) {
    this.url = `${server.replace(/^http/, 'ws')}/rooms/${code}/socket`;
    this.state = {
      connection: 'connecting',
      closed: null,
      room: null,
      snapshot: this.game.snapshot(),
      claimAt: null,
      sending: false,
    };
  }

  private readonly url: string;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  getState = () => this.state;

  start(): () => void {
    this.stopped = false;
    this.connect();
    return () => this.stop();
  }

  /** Call when the app returns to the foreground: phones silently drop sockets while asleep. */
  wake(): void {
    if (this.stopped || this.state.closed) return;
    if (this.socket?.readyState === WebSocket.OPEN) this.ping();
    else {
      this.attempts = 0;
      this.connect();
    }
  }

  destinations(from: string): string[] {
    return this.isMyTurn() ? this.game.destinations(from) : [];
  }

  needsPromotion(from: string, to: string): boolean {
    return this.isMyTurn() && this.game.needsPromotion(from, to);
  }

  move(move: MoveInput): boolean {
    const { room } = this.state;
    if (!room || !this.isMyTurn() || !this.game.move(move)) return false;
    this.pending = { game: room.game, ply: this.game.moveCount - 1, uci: toUci(move) };
    this.send({ t: 'move', ...this.pending });
    this.set({ snapshot: this.game.snapshot(), sending: true });
    return true;
  }

  resign = () => this.act((game) => ({ t: 'resign', game }));
  claimWin = () => this.act((game) => ({ t: 'claim', game }));
  rematch = () => this.act((game) => ({ t: 'rematch', game }));
  draw = (action: 'offer' | 'accept' | 'decline') => this.act((game) => ({ t: 'draw', game, action }));
  cancel = () => this.send({ t: 'cancel' });

  isMyTurn(): boolean {
    const { room, connection } = this.state;
    return (
      connection === 'online' &&
      room !== null &&
      room.opponent !== 'waiting' &&
      !this.pending &&
      !this.game.result().over &&
      this.game.turn === room.you
    );
  }

  private act(build: (game: number) => ClientMessage) {
    if (this.state.room) this.send(build(this.state.room.game));
  }

  private send(message: ClientMessage | 'ping') {
    if (this.socket?.readyState !== WebSocket.OPEN) return;
    this.socket.send(message === 'ping' ? message : JSON.stringify(message));
  }

  private connect() {
    this.dropSocket();
    const socket = new WebSocket(this.url, [SOCKET_PROTOCOL, this.key]);
    this.socket = socket;
    // Also covers a connection attempt that never gets anywhere.
    this.expectAnswer();
    socket.onmessage = (e) => {
      if (this.socket !== socket) return;
      this.answered();
      if (e.data !== 'pong') this.receive(JSON.parse(String(e.data)) as ServerMessage);
    };
    socket.onclose = (e) => {
      if (this.socket === socket) this.lost(e.code);
    };
    // A close event always follows an error.
    socket.onerror = () => undefined;
  }

  private receive(message: ServerMessage) {
    if (message.t === 'bye') return this.lost(message.code);
    if (message.t === 'rejected') {
      // The server follows this with the true position, which replaces the refused move.
      this.pending = null;
      return;
    }
    const { room } = message;
    if (this.state.connection !== 'online') {
      this.attempts = 0;
      clearInterval(this.pingTimer);
      this.pingTimer = setInterval(() => this.ping(), this.options.pingMs ?? 20_000);
    }
    const p = this.pending;
    if (p && (p.game !== room.game || room.moves.length > p.ply || room.declared)) this.pending = null;
    else if (p && this.state.connection !== 'online') this.resend(p);

    const changed = this.catchUp(room);
    this.set({
      connection: 'online',
      room,
      snapshot: changed ? this.game.snapshot() : this.state.snapshot,
      claimAt: room.claimInMs === null ? null : Date.now() + room.claimInMs,
      sending: this.pending !== null,
    });
  }

  /** The connection dropped after the move was made, and the server never got it. */
  private resend(p: { game: number; ply: number; uci: string }) {
    this.send({ t: 'move', ...p });
  }

  /** Brings the local game in line with the server's. Replaying only what's new keeps it quick. */
  private catchUp(room: RoomView): boolean {
    const want = this.pending ? [...room.moves, this.pending.uci] : room.moves;
    const have = this.game.uciMoves;
    const { declared } = room;
    const sameEnding = JSON.stringify(this.game.save().declared) === JSON.stringify(declared);
    const extendsMine = have.every((m, i) => m === want[i]);
    if (extendsMine && have.length === want.length && sameEnding) return false;
    if (extendsMine && !this.game.save().declared && !declared) {
      for (const uci of want.slice(have.length)) {
        this.game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), ...promotion(uci) });
      }
    } else {
      const rebuilt = StandardGame.restore({ version: 1, startFen: STANDARD_START_FEN, moves: want, declared });
      if (!rebuilt) throw new Error('The server sent a game this app cannot read');
      this.game = rebuilt;
    }
    return true;
  }

  private lost(code: number) {
    this.dropSocket();
    const closed =
      code === CLOSE.gone ? 'gone' : code === CLOSE.replaced ? 'replaced' : code === CLOSE.badKey ? 'not-yours' : null;
    if (closed) return this.set({ connection: 'closed', closed });
    if (this.stopped) return;
    this.set({ connection: this.state.room ? 'reconnecting' : 'connecting' });
    const waits = this.options.retryMs ?? RETRY_MS;
    const wait = waits[Math.min(this.attempts++, waits.length - 1)]!;
    // A little randomness stops every phone returning at once after a server restart.
    this.retryTimer = setTimeout(() => this.connect(), wait * (0.8 + Math.random() * 0.4));
  }

  private ping() {
    this.send('ping');
    this.expectAnswer();
    const { room } = this.state;
    const playing = room?.opponent === 'online' && !this.game.result().over;
    if (playing && ++this.pings % 2 === 0) this.send({ t: 'check' });
  }

  /** Starts the clock on a reply. Asking again doesn't restart it, or silence would go unnoticed. */
  private expectAnswer() {
    this.pongTimer ??= setTimeout(() => this.lost(1006), this.options.pongMs ?? 10_000);
  }

  private answered() {
    clearTimeout(this.pongTimer);
    this.pongTimer = undefined;
  }

  private dropSocket() {
    clearTimeout(this.retryTimer);
    this.answered();
    clearInterval(this.pingTimer);
    const old = this.socket;
    this.socket = null;
    old?.close();
  }

  private stop() {
    this.stopped = true;
    this.dropSocket();
  }

  private set(change: Partial<OnlineState>) {
    this.state = { ...this.state, ...change };
    for (const l of [...this.listeners]) l();
  }
}

const promotion = (uci: string) => (uci[4] ? { promotion: uci[4] as MoveInput['promotion'] & string } : {});
