import type { Env } from '../env';
import { fail, hash, json, randomHex, readBody } from '../http';
import { startSession, userFor } from './users';

const MINUTE = 60_000;
const CODE_MS = 10 * MINUTE;
const CODE_ATTEMPTS = 5;
const RESEND_MS = 45_000;
const CODES_PER_HOUR = 5;

export const emailReady = ({ settings: s }: Env) => s.devLogin || !!(s.brevoApiKey && s.emailFrom);
export const googleReady = ({ settings: s }: Env) => !!(s.googleClientId && s.googleClientSecret);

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
  const saved = await env.db.run(
    `INSERT INTO login_codes (email, code_hash, attempts, sent_at, sent_count, window_start, expires_at)
     VALUES ($1, $2, 0, $3, 1, $3, $4)
     ON CONFLICT (email) DO UPDATE SET
       code_hash = $2, attempts = 0, sent_at = $3, expires_at = $4,
       sent_count = CASE WHEN login_codes.window_start < $5 THEN 1 ELSE login_codes.sent_count + 1 END,
       window_start = CASE WHEN login_codes.window_start < $5 THEN $3 ELSE login_codes.window_start END
     WHERE login_codes.sent_at < $6 AND (login_codes.window_start < $5 OR login_codes.sent_count < $7)`,
    [email, await hash(`${email}:${code}`), now, now + CODE_MS, now - 60 * MINUTE, now - RESEND_MS, CODES_PER_HOUR],
  );
  if (saved === 0) return fail('wait', 429);

  if (env.settings.devLogin) console.log(`Sign-in code for ${email}: ${code}`);
  else if (!(await sendEmail(env, email, code))) return fail('busy', 502);
  return json({ ok: true });
}

async function sendEmail(env: Env, to: string, code: string) {
  const { brevoUrl, brevoApiKey, emailFrom } = env.settings;
  const [, name, address] = /^(.*?)\s*<(.+)>$/.exec(emailFrom!) ?? [null, 'Chess', emailFrom!];
  const res = await fetch(brevoUrl, {
    method: 'POST',
    headers: { 'api-key': brevoApiKey!, 'content-type': 'application/json' },
    signal: AbortSignal.timeout(10_000),
    body: JSON.stringify({
      sender: { name, email: address },
      to: [{ email: to }],
      subject: `${code} is your chess sign-in code`,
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
  const row = await env.db.one<{ code_hash: string }>(
    `UPDATE login_codes SET attempts = attempts + 1
     WHERE email = $1 AND attempts < $2 AND expires_at > $3 RETURNING code_hash`,
    [email, CODE_ATTEMPTS, Date.now()],
  );
  const saved = row?.code_hash;
  if (!saved || saved !== (await hash(`${email}:${body.code.trim()}`))) return fail('bad-code', 400);
  // Expired, not deleted, so the hourly sending limit still holds.
  const used = await env.db.run(
    'UPDATE login_codes SET expires_at = 0 WHERE email = $1 AND code_hash = $2 AND expires_at > 0',
    [email, saved],
  );
  if (used === 0) return fail('bad-code', 400);
  return json({ token: await startSession(env, await userFor(env, { email })) });
}

/** Where Google sign-in may hand control back to: the app itself, or a developer's computer. */
function mayReturnTo(url: string, env: Env) {
  if (/^chess:\/\/[\w/-]*$/.test(url)) return true;
  return env.settings.devLogin && /^(exp:\/\/|http:\/\/(localhost|127\.0\.0\.1):)/.test(url);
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
  const google = new URL(env.settings.googleAuthUrl);
  google.search = new URLSearchParams({
    client_id: env.settings.googleClientId!,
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
    return new Response(null, { status: 302, headers: { location: target, 'referrer-policy': 'no-referrer' } });
  };
  const code = url.searchParams.get('code');
  if (!code) return goBack('error', 'cancelled');

  const res = await fetch(env.settings.googleTokenUrl, {
    method: 'POST',
    body: new URLSearchParams({
      code,
      client_id: env.settings.googleClientId!,
      client_secret: env.settings.googleClientSecret!,
      redirect_uri: `${url.origin}/auth/google/callback`,
      grant_type: 'authorization_code',
    }),
  });
  const claims = res.ok ? readIdToken(((await res.json()) as { id_token?: string }).id_token) : null;
  const email = cleanEmail(claims?.email);
  if (
    !claims ||
    !email ||
    claims.email_verified !== true ||
    claims.aud !== env.settings.googleClientId ||
    !['https://accounts.google.com', 'accounts.google.com'].includes(String(claims.iss)) ||
    Number(claims.exp) * 1000 < Date.now() ||
    typeof claims.sub !== 'string'
  ) {
    return goBack('error', 'failed');
  }
  const ticket = randomHex(32);
  const userId = await userFor(env, { email, googleSub: claims.sub });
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

/** The token came straight from Google over HTTPS, so its signature adds nothing (OpenID Connect 3.1.3.7). */
function readIdToken(token: string | undefined): Record<string, unknown> | null {
  try {
    const part = token!.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(part), (c) => c.charCodeAt(0))));
  } catch {
    return null;
  }
}

async function saveSecret(
  env: Env,
  kind: 'state' | 'ticket',
  secret: string,
  challenge: string,
  lifeMs: number,
  extra: { returnTo?: string; userId?: string },
) {
  await env.db.run(
    'INSERT INTO sign_ins (secret_hash, kind, challenge, return_to, user_id, expires_at) VALUES ($1, $2, $3, $4, $5, $6)',
    [await hash(secret), kind, challenge, extra.returnTo ?? null, extra.userId ?? null, Date.now() + lifeMs],
  );
}

/** Each secret works once. */
async function takeSecret(env: Env, kind: 'state' | 'ticket', secret: string) {
  return env.db.one<{ challenge: string; return_to: string | null; user_id: string | null }>(
    `DELETE FROM sign_ins WHERE secret_hash = $1 AND kind = $2 AND expires_at > $3
     RETURNING challenge, return_to, user_id`,
    [await hash(secret), kind, Date.now()],
  );
}
