import { createServer, connect, type Socket } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LiveServer, newKey, sleep } from '../../server/test/live-server';
import { OnlineGame, type OnlineState } from '../src/online/online-game';
import { createRoom, joinRoom } from '../src/online/rooms-api';

const FAST = { pingMs: 200, pongMs: 700, retryMs: [50, 100] };

/** A cable between app and server that can be cut, or frozen like a phone losing signal. */
async function cable(target: string) {
  const { port } = new URL(target);
  const links = new Set<[Socket, Socket]>();
  let up = true;
  const server = createServer((a) => {
    if (!up) return a.destroy();
    const b = connect(Number(port), '127.0.0.1');
    const link: [Socket, Socket] = [a, b];
    links.add(link);
    a.pipe(b).pipe(a);
    for (const s of link) s.on('error', () => undefined).on('close', () => (links.delete(link), link.forEach((x) => x.destroy())));
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  return {
    url: `http://127.0.0.1:${(server.address() as { port: number }).port}`,
    cut() {
      up = false;
      for (const l of links) l.forEach((s) => s.destroy());
    },
    freeze() {
      for (const [a, b] of links) (a.unpipe(b), b.unpipe(a), a.pause(), b.pause());
    },
    mend: () => void (up = true),
    close: () => server.close(),
  };
}

const until = (g: OnlineGame, ready: (s: OnlineState) => boolean) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => (off(), reject(new Error(`Timed out: ${ready}\n${JSON.stringify({ ...g.getState(), snapshot: 0 })}`))), 4500);
    const look = () => ready(g.getState()) && (clearTimeout(timer), off(), resolve());
    const off = g.subscribe(look);
    look();
  });
const sans = (g: OnlineGame) => g.getState().snapshot.moves.map((m) => m.san);
const m = (uci: string) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4) });

describe('the app playing online', () => {
  const server = new LiveServer();
  const stops: (() => void)[] = [];
  beforeAll(() => server.start(), 40_000);
  afterAll(async () => {
    stops.forEach((s) => s());
    await server.stop();
  });

  async function table(whiteUrl = server.url) {
    const [a, b] = [newKey(), newKey()];
    const made = await createRoom(server.url, { key: a, token: null }, 'w');
    if (!made.ok) throw new Error(made.error);
    await joinRoom(server.url, { key: b, token: null }, made.code);
    const white = new OnlineGame(whiteUrl, made.code, a, FAST);
    const black = new OnlineGame(server.url, made.code, b, FAST);
    stops.push(white.start(), black.start());
    await Promise.all([white, black].map((g) => until(g, (s) => s.room?.opponent === 'online')));
    return { white, black, code: made.code };
  }

  it('plays both sides to checkmate and shows the same result', async () => {
    const { white, black } = await table();
    expect(black.move(m('e7e5'))).toBe(false);
    expect(white.destinations('e2').sort()).toEqual(['e3', 'e4']);
    for (const [i, uci] of ['f2f3', 'e7e5', 'g2g4', 'd8h4'].entries()) {
      expect((i % 2 ? black : white).move(m(uci))).toBe(true);
      await Promise.all([white, black].map((g) => until(g, (s) => s.room!.moves.length === i + 1 && !s.sending)));
      expect(white.getState().snapshot.fen).toBe(black.getState().snapshot.fen);
    }
    for (const g of [white, black]) {
      expect(g.getState().snapshot.result).toEqual({ over: true, winner: 'b', reason: 'checkmate' });
    }
    white.rematch();
    black.rematch();
    await until(white, (s) => s.room!.game === 2);
    expect(white.getState()).toMatchObject({ room: { you: 'b' }, snapshot: { moves: [], result: { over: false } } });
  });

  it('shows your own move at once, and allows only one until it is confirmed', async () => {
    const { white } = await table();
    white.move(m('e2e4'));
    expect(sans(white)).toEqual(['e4']);
    expect(white.getState().sending).toBe(true);
    expect(white.move(m('d2d4'))).toBe(false);
    await until(white, (s) => !s.sending);
  });

  it('reconnects after the connection is cut and catches up', async () => {
    const line = await cable(server.url);
    const { white, black } = await table(line.url);
    white.move(m('e2e4'));
    await until(black, (s) => s.snapshot.moves.length === 1);
    line.cut();
    await until(white, (s) => s.connection === 'reconnecting');
    expect(white.destinations('d2')).toEqual([]);
    await until(black, (s) => s.room!.opponent === 'away' && s.claimAt !== null);
    black.move(m('c7c5'));
    await until(black, (s) => !s.sending);
    line.mend();
    await until(white, (s) => s.connection === 'online' && s.snapshot.moves.length === 2);
    expect(sans(white)).toEqual(['e4', 'c5']);
    await until(black, (s) => s.room!.opponent === 'online');
    line.close();
  });

  it('resends a move that was lost when the signal froze', async () => {
    const line = await cable(server.url);
    const { white, black } = await table(line.url);
    line.freeze();
    white.move(m('e2e4'));
    await sleep(100);
    expect(black.getState().snapshot.moves).toHaveLength(0);
    await until(black, (s) => s.snapshot.moves.length === 1);
    await until(white, (s) => s.connection === 'online' && !s.sending);
    expect(sans(white)).toEqual(['e4']);
    line.close();
  });

  it('explains why a room cannot be opened', async () => {
    const lost = new OnlineGame(server.url, 'ZZZZZZ', newKey(), FAST);
    stops.push(lost.start());
    await until(lost, (s) => s.closed === 'gone');
    const { code } = await table();
    const stranger = new OnlineGame(server.url, code, newKey(), FAST);
    stops.push(stranger.start());
    await until(stranger, (s) => s.closed === 'not-yours');
    expect(await joinRoom(server.url, { key: newKey(), token: null }, code)).toEqual({ ok: false, error: 'full' });
    expect(await joinRoom('http://127.0.0.1:1', { key: newKey(), token: null }, code)).toEqual({ ok: false, error: 'offline' });
  });
});
