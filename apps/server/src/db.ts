import pg from 'pg';

// Times and counts are 64-bit in Postgres. All of ours fit a JavaScript number exactly.
pg.types.setTypeParser(pg.types.builtins.INT8, Number);

/** The database, or one transaction in it. */
export interface Sql {
  rows<T>(sql: string, args?: unknown[]): Promise<T[]>;
  one<T>(sql: string, args?: unknown[]): Promise<T | null>;
  /** Returns how many rows changed. */
  run(sql: string, args?: unknown[]): Promise<number>;
}

const over = (client: () => Pick<pg.Pool, 'query'>): Sql => ({
  rows: async <T>(sql: string, args?: unknown[]) => (await client().query(sql, args)).rows as T[],
  one: async <T>(sql: string, args?: unknown[]) => ((await client().query(sql, args)).rows[0] as T | undefined) ?? null,
  run: async (sql, args) => (await client().query(sql, args)).rowCount ?? 0,
});

const QUIET_MS = 60_000;

export class Db implements Sql {
  private pool: pg.Pool;
  private lastUsed = Date.now();
  private readonly sql = over(() => this.fresh());
  rows = this.sql.rows;
  one = this.sql.one;
  run = this.sql.run;

  constructor(
    private readonly url: string,
    private readonly connections: number,
  ) {
    this.pool = this.open();
  }

  private open() {
    const pool = new pg.Pool({
      connectionString: this.url,
      max: this.connections,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 15_000,
      query_timeout: 15_000,
    });
    // An idle connection closed by the database is replaced by the next query.
    pool.on('error', (e) => console.warn('Idle database connection closed:', e.message));
    return pool;
  }

  /**
   * Cloud Run freezes a server with nothing to do, and Neon sleeps after a few minutes. Connections
   * kept through that may be dead without our knowing, so after a quiet spell start with new ones.
   */
  private fresh() {
    const now = Date.now();
    if (now - this.lastUsed > QUIET_MS) {
      this.pool.end().catch(() => {});
      this.pool = this.open();
    }
    this.lastUsed = now;
    return this.pool;
  }

  /** Runs everything in `work`, or none of it. */
  async transaction<T>(work: (sql: Sql) => Promise<T>): Promise<T> {
    const client = await this.fresh().connect();
    let broken: Error | undefined;
    try {
      await client.query('BEGIN');
      const result = await work(over(() => client));
      await client.query('COMMIT');
      return result;
    } catch (e) {
      await client.query('ROLLBACK').catch((r: Error) => (broken = r));
      throw e;
    } finally {
      client.release(broken);
    }
  }

  close() {
    return this.pool.end();
  }
}

/** Brings the database up to date. The lock keeps two servers starting together from both trying. */
export async function migrate(db: Db, files: { name: string; sql: string }[]) {
  await db.transaction(async (sql) => {
    await sql.run('SELECT pg_advisory_xact_lock(724001)');
    await sql.run('CREATE TABLE IF NOT EXISTS migrations (name TEXT PRIMARY KEY)');
    const done = new Set((await sql.rows<{ name: string }>('SELECT name FROM migrations')).map((r) => r.name));
    for (const file of files) {
      if (done.has(file.name)) continue;
      await sql.run(file.sql);
      await sql.run('INSERT INTO migrations (name) VALUES ($1)', [file.name]);
      console.log(`Database: applied ${file.name}`);
    }
  });
}

/** True if a write failed because the value is already taken. */
export const isTaken = (e: unknown) => (e as { code?: string } | null)?.code === '23505';
