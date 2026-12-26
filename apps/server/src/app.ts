import { parseRoomCode, PLAYER_KEY, ROOM_ALPHABET, ROOM_CODE_LENGTH, SOCKET_PROTOCOL } from '@chess/core';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import { WebSocketServer } from 'ws';
import { accountRoute } from './accounts/routes';
import { signedInUser, statsOf } from './accounts/users';
import type { Env } from './env';
import { CORS, fail, hash, json, MAX_BODY, readBody } from './http';
import { invitePage } from './invite-page';
import type { Account } from './room';
import type { Rooms } from './rooms';

/**
 * POST /rooms              { key, side, rated? }  -> 201 { code }
 * POST /rooms/:code/join   { key }        -> 200 { code }
 * GET  /rooms/:code/socket                   WebSocket
 * GET  /j/:code                              invitation page
 * Creating and joining accept a signed-in player's token. Everything else is in accounts/routes.ts.
 */
async function answer(request: Request, env: Env, rooms: Rooms, visitor: string): Promise<Response> {
  const { pathname } = new URL(request.url);
  const [area, rawCode, action, ...rest] = pathname.split('/').slice(1);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

  if (area === 'j' && rawCode && action === undefined && request.method === 'GET') {
    const code = parseRoomCode(rawCode);
    return code ? invitePage(code) : fail('not-found', 404);
  }
  if (!env.limiter.allows(visitor)) return fail('busy', 429);

  const account = await accountRoute(request, env, visitor);
  if (account) return account;
  if (area !== 'rooms' || rest.length > 0 || request.method !== 'POST') return fail('not-found', 404);

  if (rawCode === undefined) {
    const body = await readBody(request);
    const key = readKey(body);
    const side = body?.side;
    if (!key || (side !== 'w' && side !== 'b' && side !== 'random')) return fail('bad-request', 400);
    const player = await hash(key);
    const who = await accountOf(request, env);
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = newCode();
      if (await rooms.create(code, player, who, side, body?.rated === true)) return json({ code }, 201);
    }
    return fail('busy', 503);
  }

  const code = parseRoomCode(rawCode);
  if (!code || action !== 'join') return fail('not-found', 404);
  const key = readKey(await readBody(request));
  if (!key) return fail('bad-request', 400);
  const joined = await rooms.join(code, await hash(key), await accountOf(request, env));
  if (joined === 'ok') return json({ code }, 200);
  return joined === 'full' ? fail('full', 409) : fail('not-found', 404);
}

/** Google's front end adds the real address last; anything before it was sent by the visitor. */
const visitorOf = (req: IncomingMessage) =>
  String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1)!.trim() || (req.socket.remoteAddress ?? 'unknown');

/** `publicUrl` is the address people use, which a server behind Google's front end can't see for itself. */
export function createApp(env: Env, rooms: Rooms, publicUrl?: string): Server {
  const server = createServer(async (req, res) => {
    let response: Response;
    try {
      const url = new URL(req.url ?? '/', publicUrl ?? `http://${req.headers.host ?? 'localhost'}`);
      const headers = new Headers();
      for (const name of ['authorization', 'content-type', 'content-length']) {
        const value = req.headers[name];
        if (typeof value === 'string') headers.set(name, value);
      }
      const size = Number(req.headers['content-length'] ?? 0);
      let body: Uint8Array<ArrayBuffer> | undefined;
      if (size > 0 && size <= MAX_BODY) {
        const parts: Buffer[] = [];
        for await (const part of req) parts.push(part as Buffer);
        body = new Uint8Array(Buffer.concat(parts));
      }
      const hasBody = body && req.method !== 'GET' && req.method !== 'HEAD';
      const request = new Request(url, { method: req.method ?? 'GET', headers, ...(hasBody ? { body } : {}) });
      response = await answer(request, env, rooms, visitorOf(req));
    } catch (e) {
      console.error('Request failed:', req.method, (req.url ?? '').split('?')[0], e);
      response = fail('busy', 503);
    }
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
    req.resume();
  });

  const sockets = new WebSocketServer({ noServer: true, maxPayload: 1000, handleProtocols: () => SOCKET_PROTOCOL });
  server.on('upgrade', async (req, socket, head) => {
    const refuse = (status: string) => socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
    socket.on('error', () => socket.destroy());
    if (!env.limiter.allows(visitorOf(req))) return refuse('429 Too Many Requests');
    const [, area, rawCode, action, ...rest] = (req.url ?? '').split('?')[0]!.split('/');
    const code = parseRoomCode(rawCode ?? '');
    if (area !== 'rooms' || !code || action !== 'socket' || rest.length > 0) return refuse('404 Not Found');
    const [protocol, key] = (req.headers['sec-websocket-protocol'] ?? '').split(',').map((s) => s.trim());
    if (protocol !== SOCKET_PROTOCOL || !key || !PLAYER_KEY.test(key)) return refuse('400 Bad Request');
    const player = await hash(key);
    sockets.handleUpgrade(req, socket, head, (ws) => rooms.connect(code, player, ws));
  });
  return server;
}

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
  const { rating } = await statsOf(env.db, user.id, 'standard');
  return { id: user.id, name: user.username, avatar: user.avatar, rating };
}
