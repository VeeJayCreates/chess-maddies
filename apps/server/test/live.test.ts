import { CLOSE } from '@chess/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LiveServer, newKey, sleep, TestClient } from './live-server';

describe('online play between separate clients', () => {
  const server = new LiveServer({ CLAIM_MS: 700 });
  beforeAll(() => server.start(), 40_000);
  afterAll(() => server.stop());

  it('creates a room, waits, then starts when the friend joins', async () => {
    const [a, b] = [newKey(), newKey()];
    const code = await server.create(a, 'b');
    expect(code).toMatch(/^[2-9A-HJKMNP-Z]{6}$/);
    const alice = new TestClient(server.url, code, a);
    await alice.until((r) => r.opponent === 'waiting');
    expect((await server.post(`/rooms/${code.toLowerCase()}/join`, { key: b })).status).toBe(200);
    const bob = new TestClient(server.url, code, b);
    await alice.until((r) => r.opponent === 'online');
    await bob.until(() => true);
    expect([alice.room!.you, bob.room!.you]).toEqual(['b', 'w']);
  });

  it('keeps both boards identical and refuses wrong turns and illegal moves', async () => {
    const { white, black } = await server.pair();
    black.move('e7e5');
    white.move('e2e5');
    await black.wait(() => black.rejections.length === 1);
    await white.wait(() => white.rejections.length === 1);
    expect([black.rejections, white.rejections]).toEqual([['not-your-turn'], ['illegal']]);
    const moves = ['f2f3', 'e7e5', 'g2g4', 'd8h4'];
    for (const [i, uci] of moves.entries()) {
      (i % 2 === 0 ? white : black).move(uci);
      await Promise.all([white, black].map((c) => c.until((r) => r.moves.length === i + 1)));
      expect(white.room!.moves).toEqual(black.room!.moves);
    }
    white.move('a2a3');
    await white.wait(() => white.rejections.length === 2);
    expect(white.rejections[1]).toBe('over');
  });

  it('seats exactly one of many people joining at the same moment', async () => {
    const code = await server.create(newKey());
    const results = await Promise.all(Array.from({ length: 8 }, () => server.post(`/rooms/${code}/join`, { key: newKey() })));
    expect(results.map((r) => r.status).sort()).toEqual([200, ...Array(7).fill(409)]);
  });

  it('turns away strangers and unknown rooms', async () => {
    const { code } = await server.pair();
    const stranger = new TestClient(server.url, code, newKey());
    await stranger.closed();
    expect(stranger.closeCode).toBe(CLOSE.badKey);
    const nowhere = new TestClient(server.url, 'ZZZZZZ', newKey());
    await nowhere.closed();
    expect(nowhere.closeCode).toBe(CLOSE.gone);
    expect((await server.post('/rooms/ZZZZZZ/join', { key: newKey() })).status).toBe(404);
    expect((await server.post(`/rooms/${code}/join`, { key: 'short' })).status).toBe(400);
    expect((await server.post('/rooms', { key: newKey(), side: 'x' })).status).toBe(400);
  });

  it('restores the game after a disconnect, including moves made meanwhile', async () => {
    const { code, keys, white, black } = await server.pair();
    white.move('e2e4');
    await black.until((r) => r.moves.length === 1);
    white.socket.close();
    await black.until((r) => r.opponent === 'away');
    black.move('e7e5');
    await black.until((r) => r.moves.length === 2);
    const again = new TestClient(server.url, code, keys[0]);
    await again.until((r) => r.moves.length === 2);
    await black.until((r) => r.opponent === 'online' && r.claimInMs === null);
    again.move('g1f3');
    await black.until((r) => r.moves.length === 3);
  });

  it('moves a seat to the newest connection', async () => {
    const { code, keys, white, black } = await server.pair();
    const second = new TestClient(server.url, code, keys[0]);
    await white.closed();
    expect(white.closeCode).toBe(CLOSE.replaced);
    await second.until((r) => r.opponent === 'online');
    await sleep(150);
    expect(black.room!.opponent).toBe('online');
  });

  it('handles draw offers, resignation and a rematch with colours swapped', async () => {
    const { white, black } = await server.pair();
    white.send({ t: 'draw', game: 1, action: 'offer' });
    await black.until((r) => r.drawOffer === 'opponent');
    black.send({ t: 'draw', game: 1, action: 'decline' });
    await white.until((r) => r.drawOffer === null && r.drawOffered);
    black.send({ t: 'draw', game: 1, action: 'offer' });
    await white.until((r) => r.drawOffer === 'opponent');
    white.send({ t: 'draw', game: 1, action: 'accept' });
    await black.until((r) => r.declared?.reason === 'agreement');
    white.send({ t: 'rematch', game: 1 });
    await black.until((r) => r.rematch.opponent);
    black.send({ t: 'rematch', game: 1 });
    await Promise.all([white.until((r) => r.game === 2), black.until((r) => r.game === 2)]);
    expect([white.room!.you, black.room!.you]).toEqual(['b', 'w']);
    black.send({ t: 'resign', game: 2 });
    await white.until((r) => r.declared?.winner === 'b');
  });

  it('lets a player claim the win once the opponent has been gone long enough', async () => {
    const { white, black } = await server.pair();
    black.socket.close();
    await white.until((r) => r.opponent === 'away');
    white.send({ t: 'claim', game: 1 });
    await white.wait(() => white.rejections.length === 1);
    expect(white.rejections).toEqual(['too-early']);
    await sleep(800);
    white.send({ t: 'claim', game: 1 });
    await white.until((r) => r.declared?.reason === 'abandonment');
    expect(white.room!.declared!.winner).toBe('w');
  });

  it('answers pings and survives rubbish input', async () => {
    const { white, black } = await server.pair();
    const pong = new Promise((r) => white.socket.addEventListener('message', (e) => e.data === 'pong' && r(true)));
    white.socket.send('ping');
    expect(await pong).toBe(true);
    white.socket.send('{"t":"move"');
    await white.wait(() => white.rejections.length === 1);
    white.move('e2e4');
    await black.until((r) => r.moves.length === 1);
  });

  it('cuts off a client that floods the room, without hurting the game', async () => {
    const { code, keys, white, black } = await server.pair();
    for (let i = 0; i < 60; i++) white.send({ t: 'resign', game: 99 });
    await white.closed();
    expect(white.closeCode).toBe(CLOSE.flood);
    const back = new TestClient(server.url, code, keys[0]);
    await back.until(() => true);
    back.move('e2e4');
    await black.until((r) => r.moves.length === 1);
  });

  it('slows down someone guessing room codes', async () => {
    const guess = () => server.call('POST', '/rooms/ZZZZZZ/join', undefined, { key: newKey() }, '8.8.8.8');
    const statuses = (await Promise.all(Array.from({ length: 300 }, guess))).map((r) => r.status);
    // At least 60, even if the limit's one-minute window turns over half way.
    expect(statuses.filter((s) => s === 429).length).toBeGreaterThanOrEqual(60);
    expect(statuses.filter((s) => s === 404).length).toBeGreaterThanOrEqual(120);
    expect((await server.post('/rooms/ZZZZZZ/join', { key: newKey() })).status).toBe(404);
  });

  it('serves an invitation page and refuses anything else', async () => {
    const page = await fetch(`${server.url}/j/abc234`);
    expect(await page.text()).toContain('chess://join/ABC234');
    expect((await fetch(`${server.url}/j/<script>`)).status).toBe(404);
    expect((await fetch(`${server.url}/rooms`)).status).toBe(404);
  });
});
