import { CLOSE, type ServerMessage, type SideChoice } from '@chess/core';
import { WebSocket, type RawData } from 'ws';
import { recordGame } from './accounts/results';
import type { Db } from './db';
import type { RoomTimes } from './env';
import { randomHex } from './http';
import { parseMessage } from './messages';
import { other, Room, type Account, type RoomData, type Seat } from './room';

/** Far more than anyone playing would send. */
const FLOOD = { messages: 40, perMs: 10_000 };
/** Timers can't be set further ahead than this. */
const LONGEST_TIMER = 2 ** 31 - 1;

interface Client {
  ws: WebSocket;
  seat: Seat;
  /** When it last sent anything. A phone that loses signal never says goodbye; it just goes quiet. */
  heard: number;
  recent: { since: number; n: number };
}

/** A room in memory. It's dropped once nobody is connected, and read back when somebody is. */
interface Table {
  code: string;
  room: Room | null;
  clients: Set<Client>;
  /** Work on one room happens strictly in order, so two moves or two joins can never overlap. */
  queue: Promise<unknown>;
  waiting: number;
  expiry: NodeJS.Timeout | undefined;
}

/** Another server has taken the room over, or it has expired. */
class LostRoom extends Error {}

/**
 * All live rooms. Every change is saved before anyone is told about it, so whatever the players have
 * seen survives a restart. While a new version is being released two servers run side by side; the
 * last one to load a room owns it, and the other sends its players over by closing their connections.
 */
export class Rooms {
  private readonly id = randomHex(8);
  private readonly tables = new Map<string, Table>();
  private readonly sweeper: NodeJS.Timeout;
  private stopping = false;

  constructor(
    private readonly db: Db,
    private readonly times: RoomTimes,
  ) {
    this.sweeper = setInterval(() => this.dropSilent(), Math.max(100, times.staleMs / 4));
  }

  /** Returns false if the code is already in use. */
  async create(code: string, player: string, account: Account | null, side: SideChoice, rated: boolean): Promise<boolean> {
    const now = Date.now();
    const room = Room.create(code, player, account, { side, rated }, now, Math.random(), this.times);
    const made = await this.db.run(
      `INSERT INTO rooms (code, data, owner, expires_at) VALUES ($1, $2, $3, $4)
       ON CONFLICT (code) DO UPDATE SET data = excluded.data, owner = excluded.owner, expires_at = excluded.expires_at
       WHERE rooms.expires_at <= $5`,
      [code, room.data, this.id, room.expiresAt(), now],
    );
    return made === 1;
  }

  join(code: string, player: string, account: Account | null): Promise<'ok' | 'full' | 'not-found'> {
    return this.inOrder(code, async (table) => {
      const room = await this.load(table);
      if (!room) return 'not-found';
      const isNew = room.seatOf(player) === null;
      if (room.join(player, account, Date.now()) === 'full') return 'full';
      if (isNew) {
        await this.save(table, room);
        this.broadcast(table, room);
      }
      return 'ok';
    });
  }

  connect(code: string, player: string, ws: WebSocket) {
    let client: Client | null = null;
    // Listening starts at once. Anything that arrives early waits its turn behind the connecting.
    ws.on('message', (raw, isBinary) => {
      if (client) client.heard = Date.now();
      if (!isBinary && String(raw) === 'ping') return void ws.send('pong');
      this.quietly(code, (table) => this.receive(table, client, isBinary ? null : raw));
    });
    ws.on('close', () => this.quietly(code, (table) => this.left(table, client)));
    ws.on('error', () => ws.terminate());

    this.quietly(code, async (table) => {
      const room = await this.load(table).catch((e) => {
        dismiss(ws, CLOSE.stale);
        throw e;
      });
      const seat = room?.seatOf(player) ?? null;
      if (!room || seat === null) return dismiss(ws, room ? CLOSE.badKey : CLOSE.gone);
      if (ws.readyState !== WebSocket.OPEN) return;
      for (const older of this.at(table, seat)) this.remove(table, older, CLOSE.replaced);
      const now = Date.now();
      client = { ws, seat, heard: now, recent: { since: now, n: 0 } };
      table.clients.add(client);
      if (room.setOnline(seat, true, now)) await this.save(table, room);
      this.broadcast(table, room);
    });
  }

  /** Everything is saved already; this tells the players to reconnect, which reaches the next server. */
  async stop() {
    this.stopping = true;
    clearInterval(this.sweeper);
    const tables = [...this.tables.values()];
    await Promise.all(tables.map((t) => t.queue));
    for (const table of tables) {
      clearTimeout(table.expiry);
      for (const c of table.clients) dismiss(c.ws, CLOSE.stale);
    }
  }

  private async receive(table: Table, client: Client | null, raw: RawData | null) {
    if (!client || !table.clients.has(client)) return;
    const { ws, seat } = client;
    const now = Date.now();
    if (now - client.recent.since > FLOOD.perMs) client.recent = { since: now, n: 0 };
    if (++client.recent.n > FLOOD.messages) {
      this.remove(table, client, CLOSE.flood);
      return this.seatChanged(table, seat);
    }
    const message = raw === null ? null : parseMessage(String(raw));
    if (!message) return send(ws, { t: 'rejected', reason: 'bad-message' });
    if (message.t === 'check') return this.confirmOwner(table);

    const room = await this.load(table);
    if (!room) return;
    const outcome = room.handle(seat, message, now);
    if (outcome === 'closed') return this.destroy(table);
    if (outcome === 'changed') {
      await this.save(table, room);
      this.broadcast(table, room);
    } else if (typeof outcome === 'object') {
      send(ws, { t: 'rejected', reason: outcome.rejected });
      // Whatever the player thought was happening, show them what really is.
      send(ws, { t: 'state', room: room.view(seat, now) });
    }
  }

  private async left(table: Table, client: Client | null) {
    if (client && table.clients.delete(client)) await this.seatChanged(table, client.seat);
  }

  private async seatChanged(table: Table, seat: Seat) {
    if (this.stopping || !table.room) return;
    if (!table.room.setOnline(seat, this.at(table, seat).length > 0, Date.now())) return;
    await this.save(table, table.room);
    this.broadcast(table, table.room);
  }

  /** Someone waiting for an opponent asks now and then whether this is still the right server. */
  private async confirmOwner(table: Table) {
    const row = await this.db.one<{ owner: string }>('SELECT owner FROM rooms WHERE code = $1', [table.code]);
    if (row?.owner !== this.id) throw new LostRoom();
  }

  private dropSilent() {
    const limit = Date.now() - this.times.staleMs;
    for (const table of this.tables.values()) {
      for (const client of table.clients) {
        if (client.heard >= limit) continue;
        this.quietly(table.code, async (t) => {
          if (!t.clients.has(client)) return;
          this.remove(t, client, CLOSE.stale);
          await this.seatChanged(t, client.seat);
        });
      }
    }
  }

  private async load(table: Table): Promise<Room | null> {
    const now = Date.now();
    if (table.room) {
      if (table.room.expiresAt() > now) return table.room;
      await this.destroy(table);
      return null;
    }
    const row = await this.db.one<{ data: RoomData }>(
      'UPDATE rooms SET owner = $2 WHERE code = $1 AND expires_at > $3 RETURNING data',
      [table.code, this.id, now],
    );
    if (!row) return null;
    table.room = new Room(row.data, this.times);
    // Nobody is connected to this server yet, whatever was true when it was saved.
    for (const seat of [0, 1] as const) table.room.setOnline(seat, false, now);
    this.expireOnTime(table);
    return table.room;
  }

  /** Saves the room, and any game that has just finished, together or not at all. */
  private async save(table: Table, room: Room) {
    await this.db.transaction(async (sql) => {
      for (const game of [...room.data.outbox]) room.recorded(game.id, await recordGame(sql, game));
      const saved = await sql.run('UPDATE rooms SET data = $2, expires_at = $3 WHERE code = $1 AND owner = $4', [
        table.code,
        room.data,
        room.expiresAt(),
        this.id,
      ]);
      if (saved === 0) throw new LostRoom();
    });
    this.expireOnTime(table);
  }

  private expireOnTime(table: Table) {
    clearTimeout(table.expiry);
    if (!table.room) return;
    const wait = Math.min(LONGEST_TIMER, Math.max(0, table.room.expiresAt() - Date.now()) + 5);
    table.expiry = setTimeout(() => this.quietly(table.code, (t) => (t.room ? this.load(t) : null)), wait);
  }

  private async destroy(table: Table) {
    const gone = await this.db.run('DELETE FROM rooms WHERE code = $1 AND owner = $2', [table.code, this.id]);
    this.empty(table, gone ? CLOSE.gone : CLOSE.stale);
  }

  private empty(table: Table, code: number) {
    table.room = null;
    for (const client of table.clients) this.remove(table, client, code);
  }

  private remove(table: Table, client: Client, code: number) {
    table.clients.delete(client);
    dismiss(client.ws, code);
  }

  private at = (table: Table, seat: Seat) => [...table.clients].filter((c) => c.seat === seat);

  private broadcast(table: Table, room: Room) {
    const now = Date.now();
    for (const c of table.clients) send(c.ws, { t: 'state', room: room.view(c.seat, now) });
  }

  private inOrder<T>(code: string, work: (table: Table) => Promise<T> | T): Promise<T> {
    let table = this.tables.get(code);
    if (!table) {
      table = { code, room: null, clients: new Set(), queue: Promise.resolve(), waiting: 0, expiry: undefined };
      this.tables.set(code, table);
    }
    const t = table;
    t.waiting++;
    const done = t.queue.then(async () => {
      try {
        return await work(t);
      } catch (e) {
        // What's in memory may no longer match what's saved. Forget it; reconnecting reads it again.
        this.empty(t, CLOSE.stale);
        throw e;
      } finally {
        if (--t.waiting === 0 && t.clients.size === 0) {
          clearTimeout(t.expiry);
          this.tables.delete(code);
        }
      }
    });
    t.queue = done.catch(() => {});
    return done;
  }

  /** For work nobody is waiting on. */
  private quietly(code: string, work: (table: Table) => unknown) {
    this.inOrder(code, work).catch((e) => {
      if (!(e instanceof LostRoom)) console.error('Room problem, players will reconnect:', e);
    });
  }
}

// A socket can close between checking it and using it; that must not break the other player.
function send(ws: WebSocket, message: ServerMessage) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message));
}

function dismiss(ws: WebSocket, code: number) {
  send(ws, { t: 'bye', code });
  ws.close(code);
  // A dead connection never answers the goodbye.
  setTimeout(() => ws.terminate(), 5000).unref();
}
