import {
  parseRoomCode,
  PLAYER_KEY,
  ROOM_ALPHABET,
  ROOM_CODE_LENGTH,
  SOCKET_PROTOCOL,
  type JoinError,
} from '@chess/core';
import type { Env } from './env';
import { invitePage } from './invite-page';

export { GameRoom } from './game-room';

// No cookies are used, so letting any site call this gives it nothing it couldn't do itself.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST',
  'Access-Control-Allow-Headers': 'content-type',
  'Access-Control-Max-Age': '86400',
};

/**
 * POST /rooms              { key, side }  -> 201 { code }
 * POST /rooms/:code/join   { key }        -> 200 { code }
 * GET  /rooms/:code/socket                   WebSocket
 * GET  /j/:code                              invitation page
 */
export default {
  async fetch(request, env): Promise<Response> {
    const { pathname } = new URL(request.url);
    const [area, rawCode, action, ...rest] = pathname.split('/').slice(1);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (rest.length > 0) return fail('not-found', 404);

    if (area === 'j' && rawCode && action === undefined && request.method === 'GET') {
      const code = parseRoomCode(rawCode);
      return code ? invitePage(code) : fail('not-found', 404);
    }
    if (area !== 'rooms') return fail('not-found', 404);

    const visitor = request.headers.get('CF-Connecting-IP') ?? 'unknown';
    if (!(await env.LIMITER.limit({ key: visitor })).success) return fail('busy', 429);

    if (rawCode === undefined && request.method === 'POST') {
      const body = await readBody(request);
      const side = body?.side;
      if (!body || (side !== 'w' && side !== 'b' && side !== 'random')) return fail('bad-request', 400);
      const player = await hash(body.key);
      for (let attempt = 0; attempt < 5; attempt++) {
        const code = newCode();
        if (await roomFor(env, code).create(code, player, side)) return json({ code }, 201);
      }
      return fail('busy', 503);
    }

    const code = parseRoomCode(rawCode ?? '');
    if (!code) return fail('not-found', 404);

    if (action === 'join' && request.method === 'POST') {
      const body = await readBody(request);
      if (!body) return fail('bad-request', 400);
      const joined = await roomFor(env, code).join(await hash(body.key));
      if (joined === 'ok') return json({ code }, 200);
      return joined === 'full' ? fail('full', 409) : fail('not-found', 404);
    }

    if (action === 'socket' && request.headers.get('Upgrade')?.toLowerCase() === 'websocket') {
      const [protocol, key] = (request.headers.get('Sec-WebSocket-Protocol') ?? '').split(',').map((s) => s.trim());
      if (protocol !== SOCKET_PROTOCOL || !key || !PLAYER_KEY.test(key)) return fail('bad-request', 400);
      const headers = new Headers(request.headers);
      headers.set('x-player', await hash(key));
      return roomFor(env, code).fetch(new Request(request, { headers }));
    }
    return fail('not-found', 404);
  },
} satisfies ExportedHandler<Env>;

const roomFor = (env: Env, code: string) => env.ROOMS.get(env.ROOMS.idFromName(code));

function newCode() {
  let code = '';
  while (code.length < ROOM_CODE_LENGTH) {
    const [n] = crypto.getRandomValues(new Uint8Array(1));
    // Skipping the uneven tail keeps every letter equally likely.
    if (n! < 256 - (256 % ROOM_ALPHABET.length)) code += ROOM_ALPHABET[n! % ROOM_ALPHABET.length];
  }
  return code;
}

async function readBody(request: Request): Promise<{ key: string; side?: unknown } | null> {
  if (Number(request.headers.get('content-length') ?? Infinity) > 500) return null;
  const body = await request.json<{ key?: unknown; side?: unknown }>().catch(() => null);
  return body && typeof body.key === 'string' && PLAYER_KEY.test(body.key)
    ? { key: body.key, side: body.side }
    : null;
}

async function hash(key: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const json = (data: unknown, status: number) => Response.json(data, { status, headers: CORS });
const fail = (error: JoinError, status: number) => json({ error }, status);
