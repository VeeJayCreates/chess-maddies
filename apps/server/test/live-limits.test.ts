import { CLOSE } from '@chess/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LiveServer, newKey, sleep, TestClient } from './live-server';

describe('expiry, dead connections and restarts', () => {
  const server = new LiveServer({ WAITING_MS: 1500, IDLE_MS: 60_000, KEEP_MS: 1000, STALE_MS: 1200 });
  beforeAll(() => server.start(), 40_000);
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
    black.goSilent();
    await white.until((r) => r.opponent === 'away');
    await black.closed();
    expect(white.closeCode).toBeNull();
  });

  it('restores a game after the server restarts', async () => {
    const { code, keys, white, black } = await server.pair();
    white.move('e2e4');
    await black.until((r) => r.moves.length === 1);
    await server.halt();
    await server.start();
    const back = new TestClient(server.url, code, keys[1]);
    await back.until((r) => r.moves[0] === 'e2e4');
    back.move('c7c5');
    await back.until((r) => r.moves.length === 2);
  }, 60_000);

  it('hands a game over to a newer server running beside the old one', async () => {
    const newer = new LiveServer({ STALE_MS: 1200 }, server);
    await newer.start();
    try {
      const { code, keys, white, black } = await server.pair();
      white.move('e2e4');
      await black.until((r) => r.moves.length === 1);
      const moved = new TestClient(newer.url, code, keys[1]);
      await moved.until((r) => r.moves.length === 1);
      moved.move('e7e5');
      await moved.until((r) => r.moves.length === 2);
      // The old server must not overwrite that, and must send its players over.
      black.move('c7c5');
      await white.closed();
      expect(white.closeCode).toBe(CLOSE.stale);
      const follows = new TestClient(newer.url, code, keys[0]);
      await follows.until((r) => r.moves.join(' ') === 'e2e4 e7e5' && r.opponent === 'online');
      // Someone who is only waiting finds out from the app's regular check.
      const second = await server.pair();
      const left = new TestClient(newer.url, second.code, second.keys[1]);
      await left.until(() => true);
      second.white.send({ t: 'check' });
      await second.white.closed();
      expect(second.white.closeCode).toBe(CLOSE.stale);
      expect((await newer.post(`/rooms/${code}/join`, { key: newKey() })).status).toBe(409);
    } finally {
      await newer.stop();
    }
  }, 60_000);
});
