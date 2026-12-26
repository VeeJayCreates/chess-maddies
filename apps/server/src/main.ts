import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { cleanUp } from './accounts/routes';
import { createApp } from './app';
import { Db, migrate } from './db';
import { newEnv, readTimes } from './env';
import { Rooms } from './rooms';

// On Cloud Run all secrets arrive as one file. Real environment variables win over it.
if (process.env.ENV_FILE && existsSync(process.env.ENV_FILE)) loadEnvFile(process.env.ENV_FILE);
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');

const db = new Db(process.env.DATABASE_URL, Number(process.env.DATABASE_POOL_MAX ?? 5));
const folder = new URL('./migrations/', import.meta.url);
await migrate(
  db,
  readdirSync(folder).filter((f) => f.endsWith('.sql')).sort().map((name) => ({ name, sql: readFileSync(new URL(name, folder), 'utf8') })),
);

const env = newEnv(db, process.env);
const rooms = new Rooms(db, readTimes(process.env));
const tidy = () => cleanUp(env).catch((e) => console.error('Clean-up failed:', e));
void tidy();
setInterval(tidy, 24 * 60 * 60 * 1000).unref();

const server = createApp(env, rooms, process.env.PUBLIC_URL);
const port = Number(process.env.PORT ?? 8080);
server.listen(port, () => console.log(`Listening on port ${port}`));

// Cloud Run allows ten seconds.
process.once('SIGTERM', async () => {
  setTimeout(() => process.exit(1), 8000).unref();
  server.close();
  await rooms.stop();
  await new Promise((r) => setTimeout(r, 300));
  await db.close();
  process.exit(0);
});
