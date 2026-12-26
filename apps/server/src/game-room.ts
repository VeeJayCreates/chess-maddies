import { CLOSE, SOCKET_PROTOCOL, type ServerMessage, type SideChoice } from '@chess/core';
import { DurableObject } from 'cloudflare:workers';
import { recordGame } from './accounts/results';
import type { Env } from './env';
import { parseMessage } from './messages';
import { other, Room, type Account, type RoomData, type Seat } from './room';

const ROOM = 'room';
const RETRY_MS = 30_000;
/** Far more than anyone playing would send. */
const FLOOD = { messages: 40, perMs: 10_000 };
const GIVE_UP_MS = 24 * 60 * 60 * 1000;

/**
 * One live room. Cloudflare runs each room in a single thread, so two moves or two joins can
 * never overlap. Between messages it can be unloaded from memory while the sockets stay open,
 * which is why everything is read back from storage and not only kept in fields.
 */
export class GameRoom extends DurableObject<Env> {
  private room: Room | null = null;
  private recording = false;
  private counts = new WeakMap<WebSocket, { since: number; n: number }>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Answered by Cloudflare itself, without waking the room or costing anything.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  /** Returns false if the code is already in use. */
  async create(code: string, player: string, account: Account | null, side: SideChoice, rated: boolean): Promise<boolean> {
    if (this.load()) return false;
    this.room = Room.create(code, player, account, { side, rated }, Date.now(), Math.random(), this.timeouts());
    this.save();
    await this.ctx.storage.setAlarm(this.room.expiresAt());
    return true;
  }

  join(player: string, account: Account | null): 'ok' | 'full' | 'not-found' {
    const room = this.load();
    if (!room) return 'not-found';
    const isNew = room.seatOf(player) === null;
    if (room.join(player, account, Date.now()) === 'full') return 'full';
    if (isNew) {
      this.save();
      this.broadcast();
    }
    return 'ok';
  }

  override async fetch(request: Request): Promise<Response> {
    const { 0: client, 1: server } = new WebSocketPair();
    const headers = { 'Sec-WebSocket-Protocol': SOCKET_PROTOCOL };
    const room = this.load();
    const seat = room?.seatOf(request.headers.get('x-player') ?? '') ?? null;
    if (!room || seat === null) {
      // A refused connection tells a phone nothing, so accept it and close with a reason.
      server.accept();
      server.close(room ? CLOSE.badKey : CLOSE.gone);
      return new Response(null, { status: 101, webSocket: client, headers });
    }
    const older = this.ctx.getWebSockets(String(seat));
    this.ctx.acceptWebSocket(server, [String(seat)]);
    server.serializeAttachment(Date.now());
    for (const ws of older) dismiss(ws, CLOSE.replaced);
    if (room.setOnline(seat, true, Date.now())) this.save();
    this.broadcast();
    return new Response(null, { status: 101, webSocket: client, headers });
  }

  override async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    const room = this.load();
    const seat = this.seatOf(ws);
    if (!room || seat === null) return dismiss(ws, CLOSE.gone);
    if (this.isFlooding(ws)) return dismiss(ws, CLOSE.flood);
    const message = parseMessage(raw);
    if (!message) return send(ws, { t: 'rejected', reason: 'bad-message' });

    if (message.t === 'check') {
      if (this.dropDeadSockets(other(seat))) this.refreshPresence(room, other(seat));
      return;
    }
    const outcome = room.handle(seat, message, Date.now());
    if (outcome === 'closed') return this.destroy();
    if (outcome === 'changed') {
      this.save();
      // Finishing brings the expiry forward; every other change only pushes it back, and the
      // alarm deals with that when it fires. That saves a storage write on every move.
      if (room.data.endedAt !== null) await this.ctx.storage.setAlarm(room.expiresAt());
      this.broadcast();
      await this.recordResults();
    } else if (typeof outcome === 'object') {
      send(ws, { t: 'rejected', reason: outcome.rejected });
      // Whatever the player thought was happening, show them what really is.
      send(ws, { t: 'state', room: room.view(seat, Date.now()) });
    }
  }

  override async webSocketClose(ws: WebSocket, code: number) {
    close(ws, code >= 3000 && code < 5000 ? code : 1000);
    this.disconnected(ws);
  }

  override async webSocketError(ws: WebSocket) {
    this.disconnected(ws);
  }

  override async alarm() {
    const room = this.load();
    if (!room) return;
    await this.recordResults();
    const now = Date.now();
    const at = room.expiresAt();
    if (room.data.outbox.length > 0 && now < at + GIVE_UP_MS) await this.ctx.storage.setAlarm(now + RETRY_MS);
    else if (at > now) await this.ctx.storage.setAlarm(at);
    else await this.destroy();
  }

  /** Copies finished games to the database. If it can't be reached, the alarm tries again. */
  private async recordResults() {
    const room = this.load();
    if (!room || this.recording) return;
    this.recording = true;
    try {
      for (let game = room.data.outbox[0]; game; game = room.data.outbox[0]) {
        room.recorded(game.id, await recordGame(this.env, game));
        this.save();
        this.broadcast();
      }
    } catch (e) {
      console.error('Could not record a game, will retry:', e);
      await this.ctx.storage.setAlarm(Date.now() + RETRY_MS);
    } finally {
      this.recording = false;
    }
  }

  private isFlooding(ws: WebSocket): boolean {
    const now = Date.now();
    let count = this.counts.get(ws);
    if (!count || now - count.since > FLOOD.perMs) this.counts.set(ws, (count = { since: now, n: 0 }));
    return ++count.n > FLOOD.messages;
  }

  private disconnected(ws: WebSocket) {
    const room = this.load();
    const seat = this.seatOf(ws);
    if (room && seat !== null) this.refreshPresence(room, seat, ws);
  }

  private refreshPresence(room: Room, seat: Seat, except?: WebSocket) {
    if (room.setOnline(seat, this.sockets(seat, except).length > 0, Date.now())) {
      this.save();
      this.broadcast();
    }
  }

  /** A phone that loses signal never says goodbye; it just stops sending pings. */
  private dropDeadSockets(seat: Seat): boolean {
    const limit = Date.now() - Number(this.env.STALE_MS);
    const dead = this.sockets(seat).filter((ws) => {
      const ping = this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? 0;
      return Math.max(ping, ws.deserializeAttachment() as number) < limit;
    });
    for (const ws of dead) dismiss(ws, CLOSE.stale);
    return dead.length > 0;
  }

  private sockets(seat: Seat, except?: WebSocket) {
    return this.ctx
      .getWebSockets(String(seat))
      .filter((ws) => ws !== except && ws.readyState === WebSocket.OPEN);
  }

  private seatOf(ws: WebSocket): Seat | null {
    const tag = this.ctx.getTags(ws)[0];
    return tag === '0' ? 0 : tag === '1' ? 1 : null;
  }

  private broadcast() {
    const room = this.load();
    if (!room) return;
    for (const seat of [0, 1] as const) {
      const message: ServerMessage = { t: 'state', room: room.view(seat, Date.now()) };
      for (const ws of this.sockets(seat)) send(ws, message);
    }
  }

  private load(): Room | null {
    if (this.room) return this.room;
    const data = this.ctx.storage.kv.get<RoomData>(ROOM);
    if (data) this.room = new Room(data, this.timeouts());
    return this.room;
  }

  /** A room is one stored value, so each move costs one row written. */
  private save() {
    if (this.room) this.ctx.storage.kv.put(ROOM, this.room.data);
  }

  private async destroy() {
    this.room = null;
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
    for (const ws of this.ctx.getWebSockets()) dismiss(ws, CLOSE.gone);
  }

  private timeouts() {
    const { WAITING_MS, IDLE_MS, KEEP_MS, CLAIM_MS } = this.env;
    return {
      waitingMs: Number(WAITING_MS),
      idleMs: Number(IDLE_MS),
      keepMs: Number(KEEP_MS),
      claimMs: Number(CLAIM_MS),
    };
  }
}

// A socket can close between checking it and using it; that must not break the other player.
function send(ws: WebSocket, message: ServerMessage) {
  try {
    ws.send(JSON.stringify(message));
  } catch {
    // Its close event will follow.
  }
}

function dismiss(ws: WebSocket, code: number) {
  send(ws, { t: 'bye', code });
  close(ws, code);
}

function close(ws: WebSocket, code: number) {
  try {
    ws.close(code);
  } catch {
    // Already closed.
  }
}
