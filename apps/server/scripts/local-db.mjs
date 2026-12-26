// A real Postgres in this process, reached the same way as the live one. For development and tests.
// All its connections share one session, so use DATABASE_POOL_MAX=1; more would get in each other's way.
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

export async function startLocalDb({ port, folder }) {
  const db = await PGlite.create(folder);
  const server = new PGLiteSocketServer({ db, port, host: '127.0.0.1', maxConnections: 20 });
  await server.start();
  return {
    url: `postgres://postgres:postgres@127.0.0.1:${port}/postgres`,
    query: (sql) => db.exec(sql),
    stop: async () => {
      await server.stop();
      await db.close();
    },
  };
}
