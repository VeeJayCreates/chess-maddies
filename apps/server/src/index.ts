import {
  parseRoomCode,
  PLAYER_KEY,
  ROOM_ALPHABET,
  ROOM_CODE_LENGTH,
  SOCKET_PROTOCOL,
} from '@chess/core';
import { accountRoute, cleanUp } from './accounts/routes';
import { signedInUser, statsOf } from './accounts/users';
import type { Env } from './env';
import { CORS, fail, hash, json, readBody } from './http';
import { infoPage } from './info-pages';
import { invitePage } from './invite-page';
import type { Account } from './room';

export { GameRoom } from './game-room';

/**
 * POST /rooms              { key, side, rated? }  -> 201 { code }
 * POST /rooms/:code/join   { key }        -> 200 { code }
 * GET  /rooms/:code/socket                   WebSocket
 * GET  /j/:code                              invitation page
 * GET  /privacy, /terms, /delete-account     pages Google Play asks for
 * Creating and joining accept a signed-in player's token. Everything else is in accounts/routes.ts.
 */
export default {
  async fetch(request, env): Promise<Response> {
    const { pathname } = new URL(request.url);
    const [area, rawCode, action, ...rest] = pathname.split('/').slice(1);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

    if (area === 'j' && rawCode && action === undefined && request.method === 'GET') {
      const code = parseRoomCode(rawCode);
      return code ? invitePage(code) : fail('not-found', 404);
    }
    const page = request.method === 'GET' && rawCode === undefined && infoPage(area ?? '');
    if (page) return page;
    const visitor = request.headers.get('CF-Connecting-IP') ?? 'unknown';
    if (!(await env.LIMITER.limit({ key: visitor })).success) return fail('busy', 429);

    const account = await accountRoute(request, env, visitor);
    if (account) return account;
    if (area !== 'rooms' || rest.length > 0) return fail('not-found', 404);

    if (rawCode === undefined && request.method === 'POST') {
      const body = await readBody(request);
      const key = readKey(body);
      const side = body?.side;
      if (!key || (side !== 'w' && side !== 'b' && side !== 'random')) return fail('bad-request', 400);
      const player = await hash(key);
      const who = await accountOf(request, env);
      for (let attempt = 0; attempt < 5; attempt++) {
        const code = newCode();
        if (await roomFor(env, code).create(code, player, who, side, body?.rated === true)) return json({ code }, 201);
      }
      return fail('busy', 503);
    }

    const code = parseRoomCode(rawCode ?? '');
    if (!code) return fail('not-found', 404);

    if (action === 'join' && request.method === 'POST') {
      const key = readKey(await readBody(request));
      if (!key) return fail('bad-request', 400);
      const joined = await roomFor(env, code).join(await hash(key), await accountOf(request, env));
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
  async scheduled(_event, env) {
    await cleanUp(env);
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

const readKey = (body: Record<string, unknown> | null) =>
  typeof body?.key === 'string' && PLAYER_KEY.test(body.key) ? body.key : null;

async function accountOf(request: Request, env: Env): Promise<Account | null> {
  const user = await signedInUser(request, env);
  if (!user) return null;
  const { rating } = await statsOf(env, user.id, 'standard');
  return { id: user.id, name: user.username, avatar: user.avatar, rating };
}
