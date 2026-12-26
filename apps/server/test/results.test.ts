import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';
import { recordGame, type FinishedGame } from '../src/accounts/results';
import { tilesAround } from '../src/accounts/leaderboard';

/** Just enough of D1, over Node's own SQLite, to test the parts that are hard to reach from outside. */
class FakeD1 {
  readonly db = new DatabaseSync(':memory:');
  failBatch = false;
  prepare(sql: string) {
    const make = (args: SQLInputValue[]) => ({
      bind: (...a: SQLInputValue[]) => make(a),
      first: async (column?: string) => {
        const row = this.db.prepare(sql).get(...args) as Record<string, unknown> | undefined;
        return row ? (column ? row[column] : row) : null;
      },
      all: async () => ({ results: this.db.prepare(sql).all(...args) }),
      runNow: () => this.db.prepare(sql).run(...args),
    });
    return make([]);
  }
  async batch(statements: { runNow(): unknown }[]) {
    this.db.exec('BEGIN');
    try {
      statements.forEach((s) => s.runNow());
      if (this.failBatch) throw new Error('database unavailable');
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }
}

describe('recording results', () => {
  let d1: FakeD1;
  const env = () => ({ DB: d1 }) as unknown as Parameters<typeof recordGame>[0];
  const game: FinishedGame = {
    id: 'g1', mode: 'standard', white: 'a', black: 'b', winner: 'w', reason: 'checkmate', moves: ['e2e4'], rated: true, endedAt: 1000,
  };
  const ratings = () => d1.db.prepare('SELECT user_id, rating, games FROM ratings ORDER BY user_id').all().map((r) => ({ ...r }));

  beforeEach(() => {
    d1 = new FakeD1();
    const folder = new URL('../migrations/', import.meta.url);
    for (const file of readdirSync(folder).sort()) d1.db.exec(readFileSync(new URL(file, folder), 'utf8'));
    for (const id of ['a', 'b']) d1.db.prepare("INSERT INTO users (id, username, avatar, created_at) VALUES (?, ?, 'n1', 0)").run(id, id);
  });

  it('counts a game once however often it is retried', async () => {
    const first = await recordGame(env(), game);
    expect(await recordGame(env(), game)).toEqual(first);
    expect(ratings()).toEqual([{ user_id: 'a', rating: 1220, games: 1 }, { user_id: 'b', rating: 1180, games: 1 }]);
    expect(first.points).toEqual({ w: 50, b: 0 });
    expect(d1.db.prepare('SELECT points FROM users ORDER BY id').all().map((r) => r.points)).toEqual([50, 0]);
  });
  it('changes nothing if saving fails half way, and works on the next try', async () => {
    d1.failBatch = true;
    await expect(recordGame(env(), game)).rejects.toThrow();
    expect(ratings()).toEqual([]);
    d1.failBatch = false;
    expect((await recordGame(env(), game)).white).toEqual({ before: 1200, after: 1220 });
  });
  it('still stores a game whose player deleted their account', async () => {
    d1.db.exec("DELETE FROM users WHERE id = 'b'");
    expect(await recordGame(env(), game)).toEqual({ white: null, black: null, unrated: null, points: null });
    expect(d1.db.prepare('SELECT white_id, black_id, rated FROM games').get()).toMatchObject({ white_id: 'a', black_id: null, rated: 0 });
  });
  it('allows more games between the same people after a day', async () => {
    const at = (n: number, endedAt: number) => recordGame(env(), { ...game, id: `x${n}`, endedAt });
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
