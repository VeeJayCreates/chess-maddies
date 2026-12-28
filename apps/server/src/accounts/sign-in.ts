import type { Env } from '../env';
import { fail, hash, json, randomHex, readBody } from '../http';
import { personFrom, readIdToken, verifyIdToken } from './google-token';
import { returnPage } from './return-page';
import { startSession, userFor } from './users';

const MINUTE = 60_000;
const CODE_MS = 10 * MINUTE;
const CODE_ATTEMPTS = 5;
const RESEND_MS = 45_000;
const CODES_PER_HOUR = 5;
const GOOGLE_AUTH = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN = 'https://oauth2.googleapis.com/token';

export const isDev = (env: Env) => env.DEV_LOGIN === '1';
export const emailReady = (env: Env) => isDev(env) || !!(env.BREVO_API_KEY && env.EMAIL_FROM);
export const googleReady = (env: Env) => !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

function cleanEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(email) ? email : null;
}

export async function sendCode(request: Request, env: Env): Promise<Response> {
  if (!emailReady(env)) return fail('not-available', 503);
  const email = cleanEmail((await readBody(request))?.email);
  if (!email) return fail('bad-email', 400);

  const now = Date.now();
  const code = String(crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000).padStart(6, '0');
  // The limits are part of the write, so parallel requests can't slip past them.
  const saved = await env.DB.prepare(
    `INSERT INTO login_codes (email, code_hash, attempts, sent_at, sent_count, window_start, expires_at)
     VALUES (?1, ?2, 0, ?3, 1, ?3, ?4)
     ON CONFLICT (email) DO UPDATE SET
       code_hash = ?2, attempts = 0, sent_at = ?3, expires_at = ?4,
       sent_count = CASE WHEN window_start < ?5 THEN 1 ELSE sent_count + 1 END,
       window_start = CASE WHEN window_start < ?5 THEN ?3 ELSE window_start END
     WHERE sent_at < ?6 AND (window_start < ?5 OR sent_count < ?7)`,
  )
    .bind(email, await hash(`${email}:${code}`), now, now + CODE_MS, now - 60 * MINUTE, now - RESEND_MS, CODES_PER_HOUR)
    .run();
  if (saved.meta.changes === 0) return fail('wait', 429);

  if (isDev(env)) console.log(`Sign-in code for ${email}: ${code}`);
  else if (!(await sendEmail(env, email, code))) return fail('busy', 502);
  return json({ ok: true });
}

async function sendEmail(env: Env, to: string, code: string) {
  // The sender looks like "Chess Maddies <codes@example.com>".
  const [, name, address] = /^(.*?)\s*<(.+)>$/.exec(env.EMAIL_FROM!) ?? [null, 'Chess Maddies', env.EMAIL_FROM!];
  const res = await fetch(env.BREVO_URL ?? 'https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': env.BREVO_API_KEY!, 'content-type': 'application/json' },
    signal: AbortSignal.timeout(10_000),
    body: JSON.stringify({
      sender: { name, email: address },
      to: [{ email: to }],
      subject: `${code} is your Chess Maddies sign-in code`,
      textContent: `Your sign-in code is ${code}. It works for 10 minutes.\n\nIf you didn't ask for it, you can ignore this email.`,
    }),
  }).catch((e: Error) => e);
  if (res instanceof Error || !res.ok) {
    console.error('Brevo did not take an email:', res instanceof Error ? res.message : res.status);
    return false;
  }
  return true;
}

export async function verifyCode(request: Request, env: Env): Promise<Response> {
  const body = await readBody(request);
  const email = cleanEmail(body?.email);
  if (!email || typeof body?.code !== 'string') return fail('bad-code', 400);
  // Counting the attempt before checking it means guesses can't be tried in parallel.
  const saved = await env.DB.prepare(
    `UPDATE login_codes SET attempts = attempts + 1
     WHERE email = ? AND attempts < ? AND expires_at > ? RETURNING code_hash`,
  )
    .bind(email, CODE_ATTEMPTS, Date.now())
    .first<string>('code_hash');
  if (!saved || saved !== (await hash(`${email}:${body.code.trim()}`))) return fail('bad-code', 400);
  // Expired, not deleted, so the hourly sending limit still holds.
  const used = await env.DB.prepare('UPDATE login_codes SET expires_at = 0 WHERE email = ? AND code_hash = ? AND expires_at > 0')
    .bind(email, saved)
    .run();
  if (used.meta.changes === 0) return fail('bad-code', 400);
  return json({ token: await startSession(env, await userFor(env, { email })) });
}

/** Where Google sign-in may hand control back to: the app itself, or a developer's computer. */
export function mayReturnTo(url: string, env: Pick<Env, 'DEV_LOGIN' | 'EXPO_RETURN'>): boolean {
  if (/^chess:\/\/[\w/-]*$/.test(url)) return true;
  if (env.EXPO_RETURN && url === env.EXPO_RETURN) return true;
  return env.DEV_LOGIN === '1' && /^(exp:\/\/|http:\/\/(localhost|127\.0\.0\.1):)/.test(url);
}

/**
 * Google sign-in in the phone's browser. The app keeps a random verifier and sends only its hash,
 * so the ticket it gets back is useless to any other app that intercepts it.
 */
export async function startGoogle(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const challenge = url.searchParams.get('challenge') ?? '';
  const returnTo = url.searchParams.get('return') ?? '';
  if (!googleReady(env)) return fail('not-available', 503);
  if (!/^[0-9a-f]{64}$/.test(challenge) || !mayReturnTo(returnTo, env)) return fail('bad-request', 400);
  const state = randomHex(32);
  await saveSecret(env, 'state', state, challenge, 10 * MINUTE, { returnTo });
  const google = new URL(env.GOOGLE_AUTH_URL ?? GOOGLE_AUTH);
  google.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID!,
    redirect_uri: `${url.origin}/auth/google/callback`,
    response_type: 'code',
    scope: 'openid email',
    prompt: 'select_account',
    state,
  }).toString();
  return Response.redirect(google.toString(), 302);
}

export async function finishGoogle(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const saved = await takeSecret(env, 'state', url.searchParams.get('state') ?? '');
  if (!saved?.return_to) return fail('bad-request', 400);
  const goBack = (key: string, value: string) => {
    const target = `${saved.return_to}${saved.return_to!.includes('?') ? '&' : '?'}${key}=${value}`;
    return returnPage(target, key === 'ticket');
  };
  const code = url.searchParams.get('code');
  if (!code) return goBack('error', 'cancelled');

  const res = await fetch(env.GOOGLE_TOKEN_URL ?? GOOGLE_TOKEN, {
    method: 'POST',
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID!,
      client_secret: env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: `${url.origin}/auth/google/callback`,
      grant_type: 'authorization_code',
    }),
  });
  // This token came straight from Google over HTTPS, so its signature adds nothing (OpenID Connect 3.1.3.7).
  const claims = res.ok ? readIdToken(((await res.json()) as { id_token?: string }).id_token) : null;
  const person = personFrom(claims, env.GOOGLE_CLIENT_ID!);
  const email = cleanEmail(person?.email);
  if (!person || !email) return goBack('error', 'failed');
  const ticket = randomHex(32);
  const userId = await userFor(env, { email, googleSub: person.googleSub });
  await saveSecret(env, 'ticket', ticket, saved.challenge, 2 * MINUTE, { userId });
  return goBack('ticket', ticket);
}

export async function redeemTicket(request: Request, env: Env): Promise<Response> {
  const body = await readBody(request);
  if (typeof body?.ticket !== 'string' || typeof body.verifier !== 'string') return fail('bad-request', 400);
  const saved = await takeSecret(env, 'ticket', body.ticket);
  if (!saved?.user_id || saved.challenge !== (await hash(body.verifier))) return fail('bad-code', 400);
  return json({ token: await startSession(env, saved.user_id) });
}

/** Android's own account picker gives the app a token from Google, with no browser involved. */
export async function googleFromApp(request: Request, env: Env): Promise<Response> {
  if (!googleReady(env)) return fail('not-available', 503);
  const token = (await readBody(request, 5000))?.idToken;
  if (typeof token !== 'string') return fail('bad-request', 400);
  const person = personFrom(await verifyIdToken(token, env), env.GOOGLE_CLIENT_ID!);
  const email = cleanEmail(person?.email);
  if (!person || !email) return fail('google-failed', 400);
  return json({ token: await startSession(env, await userFor(env, { email, googleSub: person.googleSub })) });
}

async function saveSecret(
  env: Env,
  kind: 'state' | 'ticket',
  secret: string,
  challenge: string,
  lifeMs: number,
  extra: { returnTo?: string; userId?: string },
) {
  await env.DB.prepare(
    'INSERT INTO sign_ins (secret_hash, kind, challenge, return_to, user_id, expires_at) VALUES (?, ?, ?, ?, ?, ?)',
  )
    .bind(await hash(secret), kind, challenge, extra.returnTo ?? null, extra.userId ?? null, Date.now() + lifeMs)
    .run();
}

/** Each secret works once. */
async function takeSecret(env: Env, kind: 'state' | 'ticket', secret: string) {
  return env.DB.prepare(
    `DELETE FROM sign_ins WHERE secret_hash = ? AND kind = ? AND expires_at > ?
     RETURNING challenge, return_to, user_id`,
  )
    .bind(await hash(secret), kind, Date.now())
    .first<{ challenge: string; return_to: string | null; user_id: string | null }>();
}
