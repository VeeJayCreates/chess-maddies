import { DAILY_COMPUTER_POINTS, type GameRecord, type LeaderboardEntry, type Me } from '@chess/core';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { createServer } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LiveServer, newKey, type TestClient } from './live-server';

const PUNE = 1259229;
const MUMBAI = 1275339;
const LONDON = 2643743;

/** 600 players in Pune, one stronger in London, one in Pune with no points, one who isn't sharing a city. */
const CROWD = `
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 600)
INSERT INTO users (id, username, avatar, city_id, tile, country, created_at)
SELECT 'crowd' || i, 'Crowd' || i, 'n1', c.id, c.tile, c.country, 0 FROM n, cities c WHERE c.id = ${PUNE};
UPDATE users SET points = 1000 + CAST(substr(id, 6) AS INTEGER);
INSERT INTO ratings (user_id, mode, rating, games) SELECT id, 'standard', 1300, 9 FROM users;
INSERT INTO users (id, username, avatar, city_id, tile, country, created_at) SELECT 'far', 'Londoner', 'k0', id, tile, country, 0 FROM cities WHERE id = ${LONDON};
INSERT INTO users (id, username, avatar, city_id, tile, country, created_at) SELECT 'new', 'TooNew', 'k0', id, tile, country, 0 FROM cities WHERE id = ${PUNE};
INSERT INTO users (id, username, avatar, created_at) VALUES ('hidden', 'NotSharing', 'k0', 0);
UPDATE users SET points = 2500 WHERE id = 'far';
UPDATE users SET points = 2800 WHERE id = 'hidden';`;

describe('accounts, ratings and leaderboards', () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  // Stands in for Google. The "code" it's given is the identity to return.
  const google = createServer((req, res) => {
    if (req.url === '/keys') {
      res.end(JSON.stringify({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256' }] }));
      return;
    }
    let body = '';
    req.on('data', (d) => (body += d));
    req.on('end', () => {
      const form = new URLSearchParams(body);
      const claims = { iss: 'https://accounts.google.com', aud: 'client', exp: Date.now() / 1000 + 60, ...JSON.parse(form.get('code')!) };
      const good = form.get('client_secret') === 'secret' && form.get('redirect_uri')!.endsWith('/auth/google/callback');
      res.writeHead(good ? 200 : 400, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ id_token: `x.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.x` }));
    });
  });
  let server: LiveServer;
  let ann: string, ben: string, cat: string;
  const me = async (token: string) => (await (await server.call('GET', '/me', token)).json()) as Me;
  const games = async (token: string, q = '') =>
    (await (await server.call('GET', `/me/games${q}`, token)).json()) as { games: GameRecord[]; more: boolean };
  const board = async (token: string, scope: string) =>
    ((await (await server.call('GET', `/leaderboard?scope=${scope}`, token)).json()) as { entries: LeaderboardEntry[] }).entries;

  beforeAll(async () => {
    await new Promise<void>((r) => google.listen(0, '127.0.0.1', r));
    const { port } = google.address() as { port: number };
    server = new LiveServer({
      DEV_LOGIN: 1, GOOGLE_CLIENT_ID: 'client', GOOGLE_CLIENT_SECRET: 'secret', GOOGLE_TOKEN_URL: `http://127.0.0.1:${port}/token`,
      GOOGLE_KEYS_URL: `http://127.0.0.1:${port}/keys`,
    });
    await server.migrate(CROWD);
    await server.start();
    [ann, ben, cat] = [await server.signIn('ann@example.com'), await server.signIn('ben@example.com'), await server.signIn('cat@example.com')];
  }, 60_000);
  afterAll(async () => {
    google.close();
    await server.stop();
  });

  /** Plays the moves, then Black resigns unless the moves ended the game. */
  async function finish({ white, black }: { white: TestClient; black: TestClient }, moves: string) {
    for (const [i, uci] of moves.split(' ').entries()) {
      (i % 2 ? black : white).move(uci);
      await (i % 2 ? white : black).until((r) => r.moves.length === i + 1);
    }
  }
  const TEN = 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 e1g1 g8f6 d2d3 d7d6';
  const MATE = 'f2f3 e7e5 g2g4 d8h4';

  describe('signing in', () => {
    it('refuses bad addresses and wrong codes, and stops after five guesses', async () => {
      const ip = '9.9.9.1';
      const post = (path: string, body: unknown) => server.call('POST', path, undefined, body, ip);
      expect((await post('/auth/email', { email: 'nope' })).status).toBe(400);
      expect((await post('/auth/email', { email: 'Guess@Example.com ' })).status).toBe(200);
      expect((await post('/auth/email', { email: 'guess@example.com' })).status).toBe(429);
      const code = await server.codeFor('guess@example.com');
      const wrong = code === '000000' ? '111111' : '000000';
      const tries = await Promise.all(Array.from({ length: 5 }, () => post('/auth/email/verify', { email: 'guess@example.com', code: wrong })));
      expect(tries.map((t) => t.status)).toEqual([400, 400, 400, 400, 400]);
      expect((await post('/auth/email/verify', { email: 'guess@example.com', code })).status).toBe(400);
    });

    it('uses each code once, and signing out ends the session', async () => {
      const token = await server.signIn('once@example.com');
      const code = await server.codeFor('once@example.com');
      expect((await server.call('POST', '/auth/email/verify', undefined, { email: 'once@example.com', code }, '9.9.9.2')).status).toBe(400);
      expect((await me(token)).email).toBe('once@example.com');
      await server.call('POST', '/auth/sign-out', token, undefined, '9.9.9.2');
      expect((await server.call('GET', '/me', token)).status).toBe(401);
      expect((await server.call('GET', '/me', 'f'.repeat(64))).status).toBe(401);
    });

    const verifier = 'a-long-random-verifier';
    const challenge = createHash('sha256').update(verifier).digest('hex');
    const start = (to: string) => server.call('GET', `/auth/google?challenge=${challenge}&return=${encodeURIComponent(to)}`, undefined, undefined, '9.9.9.3');
    const throughGoogle = async (who: object) => {
      const state = new URL((await start('chess://sign-in')).headers.get('location')!).searchParams.get('state')!;
      const callback = `/auth/google/callback?state=${state}&code=${encodeURIComponent(JSON.stringify(who))}`;
      const res = await server.call('GET', callback, undefined, undefined, '9.9.9.3');
      const link = /<a href="([^"]+)"/.exec(await res.text())![1]!.replace(/&amp;/g, '&');
      return { callback, back: new URL(link) };
    };

    it('signs in through Google and reaches the same account as the same email', async () => {
      const { callback, back } = await throughGoogle({ sub: 'g1', email: 'Ann@example.com', email_verified: true });
      expect(back.protocol).toBe('chess:');
      const ticket = back.searchParams.get('ticket');
      const redeem = (v: string, t = ticket) => server.call('POST', '/auth/ticket', undefined, { ticket: t, verifier: v }, '9.9.9.4');
      const { token } = (await (await redeem(verifier)).json()) as { token: string };
      expect((await me(token)).username).toBe((await me(ann)).username);
      expect((await redeem(verifier)).status).toBe(400);
      expect((await server.call('GET', callback, undefined, undefined, '9.9.9.3')).status).toBe(400);
      const stolen = (await throughGoogle({ sub: 'g1', email: 'ann@example.com', email_verified: true })).back.searchParams.get('ticket');
      expect((await redeem('someone-else', stolen)).status).toBe(400);
    });

    const idToken = (change: object = {}, key = privateKey, head: object = { alg: 'RS256', kid: 'k1' }) => {
      const claims = { iss: 'https://accounts.google.com', aud: 'client', exp: Math.floor(Date.now() / 1000) + 60, sub: 'g1', email: 'ann@example.com', email_verified: true, ...change };
      const text = [head, claims].map((part) => Buffer.from(JSON.stringify(part)).toString('base64url')).join('.');
      return `${text}.${sign('RSA-SHA256', Buffer.from(text), key).toString('base64url')}`;
    };
    const fromApp = (token: unknown, ip = '9.9.9.5') => server.call('POST', '/auth/google/app', undefined, { idToken: token }, ip);

    it("signs in with a token from Android's account picker", async () => {
      expect(await (await server.call('GET', '/config')).json()).toMatchObject({ google: true, googleClientId: 'client' });
      const res = await fromApp(idToken());
      expect(res.status).toBe(200);
      const { token } = (await res.json()) as { token: string };
      expect((await me(token)).username).toBe((await me(ann)).username);
    });

    it('refuses picker tokens that are forged, expired, or made for another app', async () => {
      const stranger = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
      const [head, , signature] = idToken().split('.');
      const altered = Buffer.from(JSON.stringify({ aud: 'client', email: 'ben@example.com' })).toString('base64url');
      const bad: [string, unknown][] = [
        ['another key', idToken({}, stranger)],
        ['unknown key id', idToken({}, privateKey, { alg: 'RS256', kid: 'k2' })],
        ['no algorithm', `${idToken({}, privateKey, { alg: 'none', kid: 'k1' }).split('.').slice(0, 2).join('.')}.`],
        ['altered', `${head}.${altered}.${signature}`],
        ['expired', idToken({ exp: Math.floor(Date.now() / 1000) - 5 })],
        ['no expiry', idToken({ exp: undefined })],
        ['another app', idToken({ aud: 'other-app' })],
        ['another issuer', idToken({ iss: 'https://evil.example' })],
        ['unverified email', idToken({ email_verified: false })],
        ['nonsense', 'x.y.z'],
        ['not text', 5],
      ];
      for (const [what, token] of bad) expect((await fromApp(token, '9.9.9.6')).status, what).toBe(400);
    });

    it('rejects unverified Google emails, tokens for other apps, and unknown return addresses', async () => {
      const unverified = await throughGoogle({ sub: 'g2', email: 'ben@example.com', email_verified: false });
      expect(unverified.back.searchParams.get('error')).toBe('failed');
      const other = await throughGoogle({ sub: 'g2', email: 'ben@example.com', email_verified: true, aud: 'other-app' });
      expect(other.back.searchParams.get('error')).toBe('failed');
      for (const bad of ['https://evil.example/', 'chess://x@evil.example', 'javascript:alert(1)', 'http://localhost.evil.example:1/']) {
        expect((await start(bad)).status, bad).toBe(400);
      }
    });
  });

  it('changes names and pictures, keeping names unique whatever the capitals', async () => {
    const change = (token: string, body: object) => server.call('PATCH', '/me', token, body);
    expect((await change(ann, { username: 'Annika', avatar: 'q4' })).status).toBe(200);
    expect(await me(ann)).toMatchObject({ username: 'Annika', avatar: 'q4' });
    expect((await change(ben, { username: 'ANNIKA' })).status).toBe(409);
    for (const username of ['ab', 'has space', '<b>x</b>', 'x'.repeat(21), 5]) expect((await change(ben, { username })).status).toBe(400);
    expect((await change(ben, { avatar: 'z9' })).status).toBe(400);
    expect((await change(ben, { username: 'Benedict' })).status).toBe(200);
  });

  it('rates a finished game for both players and lists it in their history', async () => {
    const table = await server.pair([ann, ben], true);
    expect(table.black.room).toMatchObject({ rated: true, players: { you: { name: 'Benedict', rating: 1200 }, opponent: { name: 'Annika' } } });
    await finish(table, MATE);
    await table.white.until((r) => r.ratingChange !== null);
    expect(table.white.room!.ratingChange).toEqual({ you: { before: 1200, after: 1180 }, opponent: { before: 1200, after: 1220 } });
    expect((await me(ben)).stats.standard).toEqual({ rating: 1220, games: 1, wins: 1, losses: 0, draws: 0, opponents: 1 });
    expect((await me(ann)).stats.standard).toMatchObject({ rating: 1180, losses: 1 });
    expect((await games(ann)).games[0]).toMatchObject({
      you: 'w', winner: 'b', reason: 'checkmate', moves: 2, opponent: { name: 'Benedict' }, rated: { before: 1200, after: 1180 },
    });
  });

  it('does not rate short games, casual games, guests, or playing yourself', async () => {
    const before = [await me(ann), await me(ben)];
    const short = await server.pair([ann, ben], true);
    short.black.send({ t: 'resign', game: 1 });
    await short.white.until((r) => r.unrated === 'too-short');

    const casual = await server.pair([ann, ben], false);
    const guest = await server.pair([ann, undefined], true);
    const self = await server.pair([ann, ann], true);
    for (const table of [casual, guest, self]) {
      expect(table.white.room!.rated).toBe(false);
      await finish(table, MATE);
      expect(table.white.room!.ratingChange).toBeNull();
    }
    expect([await me(ann), await me(ben)].map((m) => m.stats)).toEqual(before.map((m) => m.stats));
    expect((await games(ben)).games.map((g) => g.rated !== null)).toEqual([false, false, true]);
  });

  it('counts three games a day between the same two people, including rematches', async () => {
    const table = await server.pair([ann, ben], true);
    await finish(table, TEN);
    table.black.send({ t: 'resign', game: 1 });
    await table.white.until((r) => r.ratingChange !== null);
    for (const game of [2, 3]) {
      table.white.send({ t: 'rematch', game: game - 1 });
      table.black.send({ t: 'rematch', game: game - 1 });
      await Promise.all([table.white, table.black].map((c) => c.until((r) => r.game === game && r.ratingChange === null)));
      // Colours have swapped.
      const seats = game === 2 ? { white: table.black, black: table.white } : table;
      await finish(seats, MATE);
      await table.white.until((r) => r.ratingChange !== null || r.unrated !== null);
    }
    expect(table.white.room).toMatchObject({ ratingChange: null, unrated: 'pair-limit' });
    expect((await me(ann)).stats.standard).toMatchObject({ games: 3, wins: 2, losses: 1, opponents: 1 });
    expect((await me(ben)).stats.standard).toMatchObject({ games: 3, wins: 1, losses: 2, opponents: 1 });
  }, 15_000);

  describe('points', () => {
    const add = (token: string, game: object) => server.call('POST', '/me/computer-games', token, game);
    const won = (n: number, more: object = {}) => ({
      id: n.toString(16).padStart(16, '0'), mode: 'standard', level: 8, you: 'b', moves: MATE.split(' '), endedAt: Date.now(), ...more,
    });

    it('counts a win against the computer once, and only with a real result', async () => {
      const dan = await server.signIn('dan@example.com');
      expect((await me(dan)).points).toBe(0);
      expect(await (await add(dan, won(1))).json()).toMatchObject({ points: 80, me: { points: 80 } });
      expect(await (await add(dan, won(1))).json()).toMatchObject({ points: 80, me: { points: 80 } });
      expect(await (await add(dan, won(2, { you: 'w' }))).json()).toMatchObject({ points: 0, me: { points: 80 } });
      for (const bad of [{ moves: ['e2e4'] }, { moves: ['e2e5'] }, { moves: ['hello'] }, { level: 9 }, { mode: 'mini' }, { id: 'x' }, { endedAt: Date.now() + 1e9 }]) {
        expect((await add(dan, won(3, bad))).status, JSON.stringify(bad)).toBe(400);
      }
      expect((await add('f'.repeat(64), won(4))).status).toBe(401);
    });

    it('stops counting computer games at the daily limit', async () => {
      const eve = await server.signIn('eve@example.com');
      const got: number[] = [];
      for (let n = 0; n < 8; n++) got.push(((await (await add(eve, won(n))).json()) as { points: number }).points);
      expect(got).toEqual([80, 80, 80, 80, 80, 80, 20, 0]);
      expect((await me(eve)).points).toBe(DAILY_COMPUTER_POINTS);
      // Another day has its own limit.
      expect(await (await add(eve, won(20, { endedAt: Date.now() - 2 * 86_400_000 }))).json()).toMatchObject({ points: 80 });
    });

    it('keeps what a guest earns online until they sign in, and hands it over once', async () => {
      const table = await server.pair();
      await finish(table, MATE);
      await table.black.until((r) => r.points === 50);
      await table.white.until((r) => r.points === 0);
      const [fay, gus] = [await server.signIn('fay@example.com'), await server.signIn('gus@example.com')];
      const claim = async (token: string) => (await (await server.call('POST', '/me/claim', token, { key: table.keys[1] })).json()) as Me;
      expect((await claim(fay)).points).toBe(50);
      expect((await claim(fay)).points).toBe(50);
      expect((await claim(gus)).points).toBe(0);
      expect((await server.call('POST', '/me/claim', gus, { key: 'nope' })).status).toBe(400);
    });

    it('counts casual games for people with accounts, and three a day between the same two', async () => {
      const [hal, ivy] = [await server.signIn('hal@example.com'), await server.signIn('ivy@example.com')];
      const table = await server.pair([hal, ivy]);
      for (const game of [1, 2, 3, 4]) {
        const seats = game % 2 ? table : { white: table.black, black: table.white };
        await finish(seats, MATE);
        await seats.black.until((r) => r.game === game && r.points === (game < 4 ? 50 : 0));
        if (game < 4) {
          for (const c of [table.white, table.black]) c.send({ t: 'rematch', game });
          await Promise.all([table.white, table.black].map((c) => c.until((r) => r.game === game + 1)));
        }
      }
      expect([(await me(hal)).points, (await me(ivy)).points]).toEqual([50, 100]);
    }, 15_000);
  });

  it('finds cities by name and by rough position', async () => {
    const search = async (q: string) =>
      ((await (await server.call('GET', `/cities?q=${encodeURIComponent(q)}`)).json()) as { cities: { name: string; country: string }[] }).cities;
    expect((await search('mumb'))[0]).toMatchObject({ name: 'Mumbai', country: 'IN' });
    expect((await search('são p'))[0]!.country).toBe('BR');
    expect(await search("'; --")).toEqual([]);
    const near = await server.post('/cities/nearest', { lat: 18.5, lon: 73.9 });
    expect(await near.json()).toMatchObject({ city: { country: 'IN' } });
    expect((await server.post('/cities/nearest', { lat: 0, lon: -150 })).status).toBe(404);
    expect((await server.post('/cities/nearest', { lat: 'x', lon: 1 })).status).toBe(400);
  });

  it('shows up to 500 nearby players who chose to be listed, best first', async () => {
    expect((await server.call('GET', '/leaderboard?scope=nearby', cat)).status).toBe(409);
    expect(((await (await server.call('PUT', '/me/city', cat, { cityId: MUMBAI })).json()) as Me).city).toMatchObject({ name: 'Mumbai' });
    const nearby = await board(cat, 'nearby');
    expect(nearby).toHaveLength(500);
    expect(nearby[0]).toEqual({ rank: 1, name: 'Crowd600', avatar: 'n1', points: 1600, rating: 1300, you: false });
    expect(nearby.at(-1)).toMatchObject({ rank: 500, name: 'Crowd101' });
    const world = await board(cat, 'world');
    expect(world[0]).toMatchObject({ name: 'Londoner', rating: null });
    expect(world.some((e) => e.name === 'TooNew' || e.name === 'NotSharing')).toBe(false);
    expect((await board(cat, 'country'))[0]!.name).toBe('Crowd600');
    expect((await server.call('DELETE', '/me/city', cat)).status).toBe(200);
    expect((await me(cat)).city).toBeNull();
    expect((await server.call('GET', '/leaderboard?scope=nearby', cat)).status).toBe(409);
  });

  it('refuses offensive names, and replaces one that three different players report', async () => {
    const refused = await server.call('PATCH', '/me', cat, { username: 'b1tch' });
    expect(refused.status).toBe(400);
    expect(await refused.json()).toEqual({ error: 'username-blocked' });

    const reporter = await server.signIn('reporter@example.com');
    const report = async (token: string, name: string) => (await server.post('/reports', { name }, token)).status;
    expect((await server.call('PATCH', '/me', cat, { username: 'RudeName' })).status).toBe(200);
    expect(await report(cat, 'RudeName')).toBe(404); // not your own
    expect(await report(ann, 'NobodyHere')).toBe(404);
    expect((await server.post('/reports', { name: 'RudeName' })).status).toBe(401);
    for (const token of [ann, ann, ann, ben]) expect(await report(token, 'rudename')).toBe(200);
    expect((await me(cat)).username).toBe('RudeName'); // one player reporting again and again isn't enough
    expect(await report(reporter, 'RudeName')).toBe(200);
    expect((await me(cat)).username).toMatch(/^Player\d{6}$/);
  });

  it('deletes an account, leaving opponents their games', async () => {
    const count = (await games(ben)).games.length;
    expect((await server.call('DELETE', '/me', ann)).status).toBe(200);
    expect((await server.call('GET', '/me', ann)).status).toBe(401);
    const left = (await games(ben)).games;
    expect(left).toHaveLength(count);
    expect(left.every((g) => g.opponent === null)).toBe(true);
    // The name is free again, and the same address starts afresh.
    expect((await server.call('PATCH', '/me', ben, { username: 'annika' })).status).toBe(200);
  });

  it('treats a made-up token like no token when opening a room', async () => {
    const code = await server.create(newKey(), 'w', 'f'.repeat(64), true);
    expect(code).toHaveLength(6);
  });
});
