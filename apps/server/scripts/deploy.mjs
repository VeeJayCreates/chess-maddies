/**
 * Deploys the chess server to Google Cloud Run, in the same project as ExamPie. Safe to re-run.
 *
 *   npm run deploy -w server              # shows the plan, changes nothing
 *   npm run deploy -w server -- --apply
 *
 * Needs the gcloud CLI, signed in as the project owner, and apps/server/.env.production (see
 * .env.example). Its values go to Secret Manager through stdin and are never printed. They are one
 * secret, mounted as a file, to stay inside Secret Manager's free allowance.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildServer } from './build.mjs';

const PROJECT = 'angular-fin-330115';
const PROJECT_NUMBER = '621767366220';
const REGION = 'asia-southeast1'; // Singapore, next to the Neon database
const SERVICE = 'chess-server';
const SECRET = 'chess-server-env';
const ADDRESS = `https://${SERVICE}-${PROJECT_NUMBER}.${REGION}.run.app`;
const RUNTIME = `chess-server@${PROJECT}.iam.gserviceaccount.com`;
const BUILDER = `chess-build@${PROJECT}.iam.gserviceaccount.com`;
const ALLOWED = ['DATABASE_URL', 'BREVO_API_KEY', 'EMAIL_FROM', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'];

function gcloud(args, { input, mayFail = false, show = false } = {}) {
  const full = [...args, `--project=${PROJECT}`, '--quiet'];
  // gcloud is a .cmd file on Windows, which Node only starts through cmd.exe.
  const [cmd, argv] = process.platform === 'win32' ? ['cmd.exe', ['/d', '/c', 'gcloud', ...full]] : ['gcloud', full];
  const out = show ? 'inherit' : 'pipe';
  const r = spawnSync(cmd, argv, { input, encoding: 'utf8', stdio: [input === undefined ? 'ignore' : 'pipe', out, out] });
  if (r.error) throw r.error;
  if (r.status !== 0 && !mayFail) throw new Error(`gcloud ${args.slice(0, 3).join(' ')} failed\n${(r.stderr ?? '').slice(-1500)}`);
  return { ok: r.status === 0, out: (r.stdout ?? '').trim() };
}
/** A new service account takes a few seconds to become visible to the permission system. */
async function patiently(work) {
  for (let i = 0; ; i++) {
    try {
      return work();
    } catch (e) {
      if (i >= 5) throw e;
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
}
const step = (text) => console.log(`\n> ${text}`);

const file = fileURLToPath(new URL('../.env.production', import.meta.url));
const settings = (existsSync(file) ? readFileSync(file, 'utf8') : '')
  .split(/\r?\n/)
  .filter((l) => /^[A-Z_]+=\s*\S/.test(l) && ALLOWED.includes(l.slice(0, l.indexOf('='))));
const has = (name) => settings.some((l) => l.startsWith(`${name}=`));

console.log(`Project ${PROJECT}, region ${REGION}
Service ${SERVICE}: 0 to 1 servers, 1 CPU, 512 MB
Address ${ADDRESS}
Database: ${has('DATABASE_URL') ? 'set' : 'MISSING'}
Email sign-in: ${has('BREVO_API_KEY') && has('EMAIL_FROM') ? 'on' : 'off'}
Google sign-in: ${has('GOOGLE_CLIENT_ID') && has('GOOGLE_CLIENT_SECRET') ? 'on' : 'off'}`);
if (!process.argv.includes('--apply')) {
  console.log('\nDry run: nothing was changed. Add --apply to deploy.');
  process.exit(0);
}
if (!has('DATABASE_URL')) {
  console.error('\nPut DATABASE_URL in apps/server/.env.production first.');
  process.exit(1);
}

step('Turning on the Google services it needs');
gcloud(['services', 'enable', 'run.googleapis.com', 'cloudbuild.googleapis.com', 'artifactregistry.googleapis.com',
  'secretmanager.googleapis.com', 'iam.googleapis.com']);

step('Service accounts with only the access they need');
for (const account of [RUNTIME, BUILDER]) {
  if (!gcloud(['iam', 'service-accounts', 'describe', account], { mayFail: true }).ok) {
    gcloud(['iam', 'service-accounts', 'create', account.split('@')[0]]);
  }
}
await patiently(() => gcloud(['projects', 'add-iam-policy-binding', PROJECT, `--member=serviceAccount:${BUILDER}`,
  '--role=roles/run.builder', '--condition=None', '--format=none']));

step('Storing the settings in Secret Manager');
if (!gcloud(['secrets', 'describe', SECRET], { mayFail: true }).ok) {
  gcloud(['secrets', 'create', SECRET, '--replication-policy=automatic']);
}
const wanted = settings.join('\n');
const current = gcloud(['secrets', 'versions', 'access', 'latest', `--secret=${SECRET}`], { mayFail: true });
if (current.ok && current.out.replace(/\r/g, '') === wanted) console.log('  unchanged');
else gcloud(['secrets', 'versions', 'add', SECRET, '--data-file=-'], { input: `${wanted}\n` });
await patiently(() => gcloud(['secrets', 'add-iam-policy-binding', SECRET, `--member=serviceAccount:${RUNTIME}`,
  '--role=roles/secretmanager.secretAccessor', '--format=none']));

step('Building and deploying (a few minutes)');
// One server at most: it holds the live games, and it also caps the bill. Connections may last an
// hour, Cloud Run's longest; the app reconnects after that.
gcloud(['run', 'deploy', SERVICE, `--source=${await buildServer()}`, '--allow-unauthenticated', `--region=${REGION}`,
  `--build-service-account=projects/${PROJECT}/serviceAccounts/${BUILDER}`, `--service-account=${RUNTIME}`,
  '--min-instances=0', '--max-instances=1', '--cpu=1', '--memory=512Mi', '--concurrency=1000', '--timeout=3600',
  '--cpu-throttling', '--cpu-boost', '--port=8080',
  `--set-env-vars=PUBLIC_URL=${ADDRESS},ENV_FILE=/secrets/env`, `--set-secrets=/secrets/env=${SECRET}:latest`], { show: true });

step('Checking the live server');
const config = await fetch(`${ADDRESS}/config`);
const unknown = await fetch(`${ADDRESS}/rooms/ZZZZZZ/join`, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: '0'.repeat(32) }),
});
console.log(`  settings ${config.status} (want 200), unknown room ${unknown.status} (want 404, which shows the database answers)`);
if (config.status !== 200 || unknown.status !== 404) process.exit(1);
console.log(`\nDeployed: ${ADDRESS}`);
