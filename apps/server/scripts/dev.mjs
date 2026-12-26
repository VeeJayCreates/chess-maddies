// npm run server: the server on port 8787 with its own database, kept in apps/server/.data.
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildServer } from './build.mjs';
import { startLocalDb } from './local-db.mjs';

const folder = fileURLToPath(new URL('../.data/postgres', import.meta.url));
mkdirSync(folder, { recursive: true });
const db = await startLocalDb({ port: 54329, folder });
const out = await buildServer();
const child = spawn(process.execPath, ['--enable-source-maps', `${out}/server.mjs`], {
  stdio: 'inherit',
  // Your own settings, such as EMAIL_FROM or CLAIM_MS, pass through.
  env: { PORT: '8787', DEV_LOGIN: '1', ...process.env, DATABASE_URL: db.url, DATABASE_POOL_MAX: '1' },
});
const end = async (code) => {
  child.kill();
  await db.stop();
  process.exit(code ?? 0);
};
child.once('exit', end);
process.once('SIGINT', () => end());
process.once('SIGTERM', () => end());
