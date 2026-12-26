import { CLOSE } from '@chess/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LiveServer, newKey, sleep, TestClient } from './live-server';

describe('expiry, dead connections and restarts', () => {
  const server = new LiveServer({ WAITING_MS: 1500, IDLE_MS: 60_000, KEEP_MS: 1000, STALE_MS: 1200 });
  beforeAll(async () => {
    // A finished room stays until its result is saved, so it needs the database to go away on time.
    await server.migrate();
    await server.start();
  }, 60_000);
  afterAll(() => server.stop());

  it('removes an invitation nobody accepts', async () => {
    const code = await server.create(newKey());
    await sleep(2200);
    expect((await server.post(`/rooms/${code}/join`, { key: newKey() })).status).toBe(404);
  });

  it('cancels a waiting room on request', async () => {
    const key = newKey();
    const code = await server.create(key);
    const alice = new TestClient(server.url, code, key);
    await alice.until(() => true);
    alice.send({ t: 'cancel' });
    await alice.closed();
    expect(alice.closeCode).toBe(CLOSE.gone);
    expect((await server.post(`/rooms/${code}/join`, { key: newKey() })).status).toBe(404);
  });

  it('keeps a joined game past the invitation limit, and removes it after it ends', async () => {
    const { white, black } = await server.pair();
    await sleep(2000);
    white.move('e2e4');
    await black.until((r) => r.moves.length === 1);
    black.send({ t: 'resign', game: 1 });
    await white.until((r) => r.declared !== null);
    await Promise.all([white.closed(), black.closed()]);
    expect(white.closeCode).toBe(CLOSE.gone);
  });

  it('notices an opponent whose connection died without closing', async () => {
    const { white, black } = await server.pair();
    // Black never pings, like a phone that lost signal. White does, and asks.
    for (let i = 0; i < 4; i++) {
      white.socket.send('ping');
      await sleep(400);
    }
    white.send({ t: 'check' });
    await white.until((r) => r.opponent === 'away');
    await black.closed();
    expect(white.closeCode).toBeNull();
  });

  it('restores a game after the server restarts', async () => {
    const { code, keys, white, black } = await server.pair();
    white.move('e2e4');
    await black.until((r) => r.moves.length === 1);
    await server.stop();
    await server.start();
    const back = new TestClient(server.url, code, keys[1]);
    await back.until((r) => r.moves[0] === 'e2e4');
    back.move('c7c5');
    await back.until((r) => r.moves.length === 2);
  }, 60_000);
});
