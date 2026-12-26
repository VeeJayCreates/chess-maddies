import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { recordGame, type FinishedGame } from '../src/accounts/results';
import { startLocalDb, type LocalDb } from '../scripts/local-db.mjs';
import { Db, migrate } from '../src/db';
import { freePort } from './live-server';
import { tilesAround } from '../src/accounts/leaderboard';

describe('recording results', () => {
  let local: LocalDb;
  let db: Db;
  const game: FinishedGame = {
    id: 'g1', mode: 'standard', white: 'a', black: 'b', winner: 'w', reason: 'checkmate', moves: ['e2e4'], rated: true, endedAt: 1000,
  };
  const record = (g: FinishedGame) => db.transaction((sql) => recordGame(sql, g));
  const ratings = () => db.rows<{ games: number }>('SELECT user_id, rating, games FROM ratings ORDER BY user_id');
  const schema = [{ name: '0001', sql: readFileSync(new URL('../migrations/0001_accounts.sql', import.meta.url), 'utf8') }];

  beforeAll(async () => {
    local = await startLocalDb({ port: await freePort() });
    db = new Db(local.url, 1);
    // Two servers starting together must not both try.
    await Promise.all([migrate(db, schema), migrate(db, schema)]);
  }, 40_000);
  afterAll(async () => {
    await db.close();
    await local.stop();
  });
  beforeEach(async () => {
    await db.run('TRUNCATE users, games, ratings CASCADE');
    for (const id of ['a', 'b']) await db.run("INSERT INTO users (id, username, avatar, created_at) VALUES ($1, $1, 'n1', 0)", [id]);
  });

  it('counts a game once however often it is retried', async () => {
    const first = await record(game);
    expect(await record(game)).toEqual(first);
    expect(await ratings()).toEqual([{ user_id: 'a', rating: 1220, games: 1 }, { user_id: 'b', rating: 1180, games: 1 }]);
  });
  it('changes nothing if saving fails half way, and works on the next try', async () => {
    const failing = db.transaction(async (sql) => {
      await recordGame(sql, game);
      throw new Error('stopped half way');
    });
    await expect(failing).rejects.toThrow('stopped half way');
    expect(await ratings()).toEqual([]);
    expect((await record(game)).white).toEqual({ before: 1200, after: 1220 });
  });
  it('still stores a game whose player deleted their account', async () => {
    await db.run("DELETE FROM users WHERE id = 'b'");
    expect(await record(game)).toEqual({ white: null, black: null, unrated: null });
    expect(await db.one('SELECT white_id, black_id, rated FROM games')).toMatchObject({ white_id: 'a', black_id: null, rated: false });
  });
  it('counts every game when several finish together', async () => {
    await db.run("INSERT INTO users (id, username, avatar, created_at) VALUES ('c', 'c', 'n1', 0)");
    await Promise.all([record(game), record({ ...game, id: 'g2', black: 'c' }), record({ ...game, id: 'g3', white: 'c', black: 'a' })]);
    expect((await ratings()).map((r) => r.games)).toEqual([3, 1, 2]);
  });
  it('allows more games between the same people after a day', async () => {
    const at = (n: number, endedAt: number) => record({ ...game, id: `x${n}`, endedAt });
    for (const n of [1, 2, 3]) expect((await at(n, 1000 + n)).unrated).toBeNull();
    expect((await at(4, 2000)).unrated).toBe('pair-limit');
    expect((await at(5, 2000 + 24 * 3600_000)).unrated).toBeNull();
  });
});

describe('neighbouring map tiles', () => {
  it('wraps at the date line, widens towards the poles, and stays on the map', () => {
    const tile = (lat: number, lon: number) => (lat + 90) * 360 + lon + 180;
    expect(tilesAround(tile(0, 0)).length).toBe(9);
    expect(tilesAround(tile(0, 179))).toContain(tile(0, -180));
    expect(tilesAround(tile(60, 10)).length).toBeGreaterThan(9);
    for (const t of tilesAround(tile(89, 0))) expect(t).toBeLessThan(180 * 360);
  });
});
