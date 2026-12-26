import { START_RATING, type City, type Me, type RatingMode, type Stats } from '@chess/core';
import type { Env } from '../env';
import { hash, randomHex } from '../http';

const SESSION_MS = 180 * 24 * 60 * 60 * 1000;

export interface User {
  id: string;
  username: string;
  avatar: string;
  email: string | null;
  city_id: number | null;
  tile: number | null;
  country: string | null;
  points: number;
}

export async function signedInUser(request: Request, env: Env): Promise<User | null> {
  const token = /^Bearer ([0-9a-f]{64})$/.exec(request.headers.get('authorization') ?? '')?.[1];
  if (!token) return null;
  return env.DB.prepare(
    `SELECT u.id, u.username, u.avatar, u.email, u.city_id, u.tile, u.country, u.points
     FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?`,
  )
    .bind(await hash(token), Date.now())
    .first<User>();
}

export async function startSession(env: Env, userId: string): Promise<string> {
  const token = randomHex(32);
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
    .bind(await hash(token), userId, Date.now() + SESSION_MS)
    .run();
  return token;
}

/**
 * Finds or creates the account for someone who has just proved who they are. Google and email
 * sign-in with the same address reach the same account, as both prove control of that address.
 */
export async function userFor(env: Env, who: { email: string; googleSub?: string }): Promise<string> {
  const sub = who.googleSub ?? null;
  const find = async () => {
    const bySub = sub && (await env.DB.prepare('SELECT id FROM users WHERE google_sub = ?').bind(sub).first<string>('id'));
    if (bySub) return bySub;
    const byEmail = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(who.email).first<string>('id');
    if (byEmail && sub) {
      await env.DB.prepare('UPDATE users SET google_sub = ? WHERE id = ? AND google_sub IS NULL').bind(sub, byEmail).run();
    }
    return byEmail;
  };
  for (let attempt = 0; attempt < 5; attempt++) {
    const found = await find();
    if (found) return found;
    const id = randomHex(12);
    const digits = String(crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000).padStart(6, '0');
    // Does nothing if the name, or the email in a simultaneous sign-in, was just taken; then look again.
    await env.DB.prepare(
      'INSERT OR IGNORE INTO users (id, username, avatar, email, google_sub, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    )
      .bind(id, `Player${digits}`, `n${Number(digits) % 6}`, who.email, sub, Date.now())
      .run();
  }
  throw new Error('Could not create an account');
}

const NEW_PLAYER: Stats = { rating: START_RATING, games: 0, wins: 0, losses: 0, draws: 0, opponents: 0 };

export async function statsOf(env: Env, userId: string, mode: RatingMode): Promise<Stats> {
  const row = await env.DB.prepare(
    'SELECT rating, games, wins, losses, draws, opponents FROM ratings WHERE user_id = ? AND mode = ?',
  )
    .bind(userId, mode)
    .first<Stats>();
  return row ?? NEW_PLAYER;
}

export async function describeUser(env: Env, user: User): Promise<Me> {
  const city =
    user.city_id === null
      ? null
      : await env.DB.prepare('SELECT id, name, country FROM cities WHERE id = ?').bind(user.city_id).first<City>();
  return {
    username: user.username,
    avatar: user.avatar,
    email: user.email,
    points: user.points,
    stats: { standard: await statsOf(env, user.id, 'standard') },
    city,
  };
}
