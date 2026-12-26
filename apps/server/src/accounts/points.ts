import {
  computerPoints,
  DAILY_COMPUTER_POINTS,
  dayOf,
  parseComputerGame,
  PLAYER_KEY,
  replayStandard,
  type GameResult,
} from '@chess/core';
import { MiniGame } from '@chess/mini';
import type { Env } from '../env';
import { fail, hash, json, readBody } from '../http';
import { describeUser, type User } from './users';

const DAY = 24 * 60 * 60 * 1000;
/** How long points wait for someone to sign in. */
const GUEST_KEEP_MS = 365 * DAY;

export const ownerOfUser = (id: string) => `u:${id}`;
export const ownerOfGuest = (keyHash: string) => `g:${keyHash}`;

/** The writes that credit one player for one game. They fail together if that game is already there. */
export function creditPoints(
  env: Env,
  credit: { id: string; owner: string; opponent: string | null; points: number; endedAt: number },
): D1PreparedStatement[] {
  const { id, owner, opponent, points, endedAt } = credit;
  const user = owner.startsWith('u:') ? owner.slice(2) : null;
  const writes = [
    env.DB.prepare('INSERT INTO points (id, owner, opponent, points, ended_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(id, owner, opponent, points, endedAt, user ? null : endedAt + GUEST_KEEP_MS),
  ];
  if (user && points > 0) writes.push(env.DB.prepare('UPDATE users SET points = points + ? WHERE id = ?').bind(points, user));
  return writes;
}

const describeAgain = async (env: Env, user: User) => {
  const points = await env.DB.prepare('SELECT points FROM users WHERE id = ?').bind(user.id).first<number>('points');
  return describeUser(env, { ...user, points: points ?? 0 });
};

/** Gives a player the points their phone earned online before they signed in. */
export async function claimGuestPoints(request: Request, env: Env, user: User): Promise<Response> {
  const key = (await readBody(request))?.key;
  if (typeof key !== 'string' || !PLAYER_KEY.test(key)) return fail('bad-request', 400);
  const guest = ownerOfGuest(await hash(key));
  await env.DB.batch([
    env.DB.prepare('UPDATE users SET points = points + (SELECT COALESCE(SUM(points), 0) FROM points WHERE owner = ?) WHERE id = ?')
      .bind(guest, user.id),
    env.DB.prepare('UPDATE points SET owner = ?, expires_at = NULL WHERE owner = ?').bind(ownerOfUser(user.id), guest),
  ]);
  return json(await describeAgain(env, user));
}

/**
 * Counts a win or draw against the computer. The moves are replayed here, so the result has to be
 * real, but nothing can prove that the computer played the other side. That is why there's a daily limit.
 */
export async function addComputerGame(request: Request, env: Env, user: User): Promise<Response> {
  const game = parseComputerGame(await readBody(request, 8000), Date.now());
  if (!game) return fail('bad-request', 400);
  const id = `${user.id}:${game.id}`;
  const owner = ownerOfUser(user.id);
  let points = await env.DB.prepare('SELECT points FROM points WHERE id = ?').bind(id).first<number>('points');
  if (points === null) {
    const result = game.mode === 'mini' ? replayMini(game.moves) : replayStandard(game.moves);
    if (!result?.over) return fail('bad-request', 400);
    const day = dayOf(game.endedAt) * DAY;
    const today = await env.DB.prepare(
      'SELECT COALESCE(SUM(points), 0) AS n FROM points WHERE owner = ? AND ended_at >= ? AND ended_at < ? AND opponent IS NULL',
    )
      .bind(owner, day, day + DAY)
      .first<number>('n');
    points = Math.min(computerPoints(game.mode, game.level, result, game.you), Math.max(0, DAILY_COMPUTER_POINTS - today!));
    await env.DB.batch(creditPoints(env, { id, owner, opponent: null, points, endedAt: game.endedAt }));
  }
  return json({ points, me: await describeAgain(env, user) });
}

const replayMini = (moves: string[]): GameResult | null => {
  const game = new MiniGame();
  return MiniGame.restore({ ...game.save(), moves })?.result() ?? null;
};
