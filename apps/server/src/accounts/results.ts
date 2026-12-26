import {
  newRating,
  onlinePoints,
  RATED_MIN_PLIES,
  RATED_PAIR_LIMIT,
  type Color,
  type EndReason,
  type RatingChange,
  type RatingMode,
  type UnratedReason,
} from '@chess/core';
import type { Env } from '../env';
import { creditPoints, ownerOfGuest, ownerOfUser } from './points';
import { statsOf } from './users';

export interface FinishedGame {
  id: string;
  mode: RatingMode;
  /** Account ids, or null for someone playing without one. */
  white: string | null;
  black: string | null;
  /** Hashes of the phones' keys, which is all that's known about someone without an account. */
  phones?: Record<Color, string>;
  winner: Color | null;
  reason: EndReason;
  moves: string[];
  /** Both players are signed in and asked for a rated game. */
  rated: boolean;
  endedAt: number;
}

export interface RecordedGame {
  white: RatingChange | null;
  black: RatingChange | null;
  unrated: UnratedReason | null;
  /** Null if the game was too short, or one of too many between the same two people. */
  points: Record<Color, number> | null;
}

const DAY = 24 * 60 * 60 * 1000;

/**
 * Stores a finished game and moves the ratings, all or nothing. Calling it again for the same
 * game returns what was stored the first time, so it can be retried safely.
 */
export async function recordGame(env: Env, game: FinishedGame): Promise<RecordedGame> {
  const stored = await findStored(env, game.id);
  if (stored) return stored;

  // An account can be deleted while its last game is still going.
  const exists = async (id: string | null) =>
    id !== null && (await env.DB.prepare('SELECT 1 FROM users WHERE id = ?').bind(id).first()) ? id : null;
  const white = await exists(game.white);
  const black = await exists(game.black);
  const tooShort = game.moves.length < RATED_MIN_PLIES && game.reason !== 'checkmate';
  const both = game.rated && white !== null && black !== null && white !== black;
  const earlier = both ? await gamesBetween(env, white, black, game.endedAt - DAY) : null;
  let unrated: UnratedReason | null = null;
  if (both && tooShort) unrated = 'too-short';
  else if (earlier && earlier.today >= RATED_PAIR_LIMIT) unrated = 'pair-limit';

  const result: RecordedGame = { white: null, black: null, unrated, points: null };
  const writes: D1PreparedStatement[] = [];
  const owner = (color: Color, asked: string | null, account: string | null) =>
    account ? ownerOfUser(account) : asked === null && game.phones ? ownerOfGuest(game.phones[color]) : null;
  const [w, b] = [owner('w', game.white, white), owner('b', game.black, black)];
  if (w && b && w !== b) {
    const counts = !tooShort && (await countedBetween(env, w, b, game.endedAt - DAY)) < RATED_PAIR_LIMIT;
    const ending = { over: true, winner: game.winner, reason: game.reason } as const;
    // Two guests leave no game record, so these rows are also what marks the game as saved.
    if (counts) {
      const points = (result.points = { w: onlinePoints(ending, 'w'), b: onlinePoints(ending, 'b') });
      const { id, endedAt } = game;
      writes.push(
        ...creditPoints(env, { id: `${id}:w`, owner: w, opponent: b, points: points.w, endedAt }),
        ...creditPoints(env, { id: `${id}:b`, owner: b, opponent: w, points: points.b, endedAt }),
      );
    }
  }
  if (both && !unrated) {
    const [w, b] = [await statsOf(env, white, game.mode), await statsOf(env, black, game.mode)];
    const score = game.winner === null ? 0.5 : game.winner === 'w' ? 1 : 0;
    result.white = { before: w.rating, after: newRating(w.rating, b.rating, score, w.games) };
    result.black = { before: b.rating, after: newRating(b.rating, w.rating, (1 - score) as 0 | 0.5 | 1, b.games) };
    const newOpponent = earlier!.ever === 0 ? 1 : 0;
    // Added as a difference, so a game finishing elsewhere at the same moment isn't overwritten.
    const update = (id: string, c: RatingChange, s: number) =>
      env.DB.prepare(
        `INSERT INTO ratings (user_id, mode, rating, games, wins, losses, draws, opponents)
         VALUES (?1, ?2, ?3, 1, ?5, ?6, ?7, ?8)
         ON CONFLICT (user_id, mode) DO UPDATE SET
           rating = rating + ?4, games = games + 1, wins = wins + ?5, losses = losses + ?6,
           draws = draws + ?7, opponents = opponents + ?8`,
      ).bind(id, game.mode, c.after, c.after - c.before, +(s === 1), +(s === 0), +(s === 0.5), newOpponent);
    writes.push(update(white, result.white, score), update(black, result.black, 1 - score));
  }
  // If the game is already there, this fails and undoes the whole batch.
  if (white || black) writes.push(
    env.DB.prepare(
      `INSERT INTO games (id, mode, white_id, black_id, winner, reason, moves, ply, rated,
         white_before, white_after, black_before, black_after, ended_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      game.id, game.mode, white, black, game.winner, game.reason, game.moves.join(' '), game.moves.length,
      result.white ? 1 : 0, result.white?.before ?? null, result.white?.after ?? null,
      result.black?.before ?? null, result.black?.after ?? null, game.endedAt,
    ),
  );
  if (writes.length > 0) await env.DB.batch(writes);
  return result;
}

async function findStored(env: Env, id: string): Promise<RecordedGame | null> {
  const g = await env.DB.prepare(
    'SELECT rated, white_before, white_after, black_before, black_after FROM games WHERE id = ?',
  )
    .bind(id)
    .first<{ rated: number; white_before: number; white_after: number; black_before: number; black_after: number }>();
  const { results } = await env.DB.prepare('SELECT id, points FROM points WHERE id IN (?, ?)')
    .bind(`${id}:w`, `${id}:b`)
    .all<{ id: string; points: number }>();
  if (!g && results.length === 0) return null;
  const of = (color: Color) => results.find((r) => r.id.endsWith(color))?.points ?? 0;
  const points = results.length > 0 ? { w: of('w'), b: of('b') } : null;
  if (!g?.rated) return { white: null, black: null, unrated: null, points };
  return {
    white: { before: g.white_before, after: g.white_after },
    black: { before: g.black_before, after: g.black_after },
    unrated: null,
    points,
  };
}

/** How many games between these two, with or without accounts, have earned points since then. */
async function countedBetween(env: Env, a: string, b: string, since: number): Promise<number> {
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM points WHERE owner = ? AND opponent = ? AND ended_at > ?')
    .bind(a, b, since)
    .first<number>('n');
  return n ?? 0;
}

/** How many rated games these two have played, ever and recently. Playing one friend over and over proves little. */
async function gamesBetween(env: Env, a: string, b: string, since: number) {
  const row = await env.DB.prepare(
    `SELECT COUNT(*) AS ever, COALESCE(SUM(ended_at > ?3), 0) AS today FROM (
       SELECT ended_at FROM games WHERE white_id = ?1 AND black_id = ?2 AND rated = 1
       UNION ALL SELECT ended_at FROM games WHERE white_id = ?2 AND black_id = ?1 AND rated = 1)`,
  )
    .bind(a, b, since)
    .first<{ ever: number; today: number }>();
  return row!;
}
