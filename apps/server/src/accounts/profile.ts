import { AVATAR, USERNAME, type Color, type EndReason, type GameRecord } from '@chess/core';
import type { Env } from '../env';
import { fail, hash, json, readBody } from '../http';
import { nameAllowed } from './names';
import { ownerOfUser } from './points';
import { describeUser, type User } from './users';

export async function changeProfile(request: Request, env: Env, user: User): Promise<Response> {
  const body = await readBody(request);
  const username = body?.username ?? user.username;
  const avatar = body?.avatar ?? user.avatar;
  if (!body || typeof avatar !== 'string' || !AVATAR.test(avatar)) return fail('bad-request', 400);
  if (typeof username !== 'string' || !USERNAME.test(username)) return fail('username-invalid', 400);
  if (username !== user.username && !nameAllowed(username)) return fail('username-blocked', 400);
  const saved = await env.DB.prepare('UPDATE OR IGNORE users SET username = ?, avatar = ? WHERE id = ?')
    .bind(username, avatar, user.id)
    .run();
  if (saved.meta.changes === 0) return fail('username-taken', 409);
  return json(await describeUser(env, { ...user, username, avatar }));
}

/** Removes the account for good. Opponents keep their games, without this player's name. */
export async function deleteAccount(env: Env, user: User): Promise<Response> {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM login_codes WHERE email = ?').bind(user.email),
    env.DB.prepare('DELETE FROM points WHERE owner = ?').bind(ownerOfUser(user.id)),
    env.DB.prepare('DELETE FROM users WHERE id = ?').bind(user.id),
  ]);
  return json({ ok: true });
}

export async function signOut(request: Request, env: Env): Promise<Response> {
  const token = request.headers.get('authorization')?.slice('Bearer '.length) ?? '';
  await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await hash(token)).run();
  return json({ ok: true });
}

const PAGE = 20;

export async function listGames(request: Request, env: Env, user: User): Promise<Response> {
  const before = Number(new URL(request.url).searchParams.get('before') ?? Number.MAX_SAFE_INTEGER);
  if (!Number.isSafeInteger(before)) return fail('bad-request', 400);
  // Two limited lookups, one per colour, so a long history costs no more than a short one.
  const side = (mine: string, theirs: string, color: Color) =>
    `SELECT * FROM (SELECT id, '${color}' AS you, ${theirs}_id AS other, winner, reason, ply, rated,
       ${mine}_before AS rating_before, ${mine}_after AS rating_after, ended_at
     FROM games WHERE ${mine}_id = ?1 AND ended_at < ?2 ORDER BY ended_at DESC LIMIT ${PAGE + 1})`;
  const { results } = await env.DB.prepare(
    `SELECT g.*, u.username, u.avatar FROM (
       ${side('white', 'black', 'w')} UNION ALL ${side('black', 'white', 'b')}
       ORDER BY ended_at DESC LIMIT ${PAGE + 1}) g
     LEFT JOIN users u ON u.id = g.other ORDER BY g.ended_at DESC`,
  )
    .bind(user.id, before)
    .all<Row>();
  const games = results.slice(0, PAGE).map(
    (g): GameRecord => ({
      id: g.id,
      you: g.you,
      opponent: g.username && g.avatar ? { name: g.username, avatar: g.avatar } : null,
      winner: g.winner,
      reason: g.reason,
      moves: Math.ceil(g.ply / 2),
      rated: g.rated ? { before: g.rating_before!, after: g.rating_after! } : null,
      endedAt: g.ended_at,
    }),
  );
  return json({ games, more: results.length > PAGE });
}

interface Row {
  id: string;
  you: Color;
  username: string | null;
  avatar: string | null;
  winner: Color | null;
  reason: EndReason;
  ply: number;
  rated: number;
  rating_before: number | null;
  rating_after: number | null;
  ended_at: number;
}
