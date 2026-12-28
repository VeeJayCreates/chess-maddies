import type { Env } from '../env';

const GOOGLE_KEYS = 'https://www.googleapis.com/oauth2/v3/certs';
const KEEP_KEYS_MS = 60 * 60_000;

type Claims = Record<string, unknown>;
type Key = JsonWebKey & { kid?: string };
let keys: { list: Key[]; at: number } | null = null;

const bytes = (part: string) =>
  Uint8Array.from(atob(part.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const decode = (part: string) => JSON.parse(new TextDecoder().decode(bytes(part))) as Claims;

/** What the token says, without checking who signed it. */
export function readIdToken(token: string | undefined): Claims | null {
  try {
    return decode(token!.split('.')[1]!);
  } catch {
    return null;
  }
}

/** What the token says, if Google signed it. For tokens that come from a phone, which could send anything. */
export async function verifyIdToken(token: string, env: Env): Promise<Claims | null> {
  const [head, body, signature, ...rest] = token.split('.');
  if (!head || !body || !signature || rest.length > 0) return null;
  try {
    const { alg, kid } = decode(head);
    if (alg !== 'RS256' || typeof kid !== 'string') return null;
    const jwk = await googleKey(kid, env);
    if (!jwk) return null;
    const rsa = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
    const key = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: jwk.n!, e: jwk.e! }, rsa, false, ['verify']);
    const signed = new TextEncoder().encode(`${head}.${body}`);
    return (await crypto.subtle.verify(rsa.name, key, bytes(signature), signed)) ? decode(body) : null;
  } catch (e) {
    console.error('Could not check a Google token:', e instanceof Error ? e.message : e);
    return null;
  }
}

/** Google changes its keys every few weeks, so an unknown one means it's time to fetch them again. */
async function googleKey(kid: string, env: Env): Promise<Key | undefined> {
  const known = keys && Date.now() - keys.at < KEEP_KEYS_MS && keys.list.find((k) => k.kid === kid);
  if (known) return known;
  const res = await fetch(env.GOOGLE_KEYS_URL ?? GOOGLE_KEYS, { signal: AbortSignal.timeout(8_000) });
  if (!res.ok) throw new Error(`Google keys: ${res.status}`);
  keys = { list: ((await res.json()) as { keys: Key[] }).keys, at: Date.now() };
  return keys.list.find((k) => k.kid === kid);
}

/** The person a token is about, if it was made for this app and is still valid. */
export function personFrom(claims: Claims | null, clientId: string): { email: string; googleSub: string } | null {
  if (
    !claims ||
    typeof claims.email !== 'string' ||
    claims.email_verified !== true ||
    claims.aud !== clientId ||
    !['https://accounts.google.com', 'accounts.google.com'].includes(String(claims.iss)) ||
    !(Number(claims.exp) * 1000 > Date.now()) ||
    typeof claims.sub !== 'string'
  ) {
    return null;
  }
  return { email: claims.email, googleSub: claims.sub };
}
