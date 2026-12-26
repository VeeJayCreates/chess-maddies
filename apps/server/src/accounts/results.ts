import {
  newRating,
  RATED_MIN_PLIES,
  RATED_PAIR_LIMIT,
  type Color,
  type EndReason,
  type RatingChange,
  type RatingMode,
  type UnratedReason,
} from '@chess/core';
import type { Env } from '../env';
import { statsOf } from './users';

export interface FinishedGame {
  id: string;
  mode: RatingMode;
  /** Account ids, or null for someone playing without one. */
  white: string | null;
  black: string | null;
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
  const both = game.rated && white !== null && black !== null && white !== black;
  const earlier = both ? await gamesBetween(env, white, black, game.endedAt - DAY) : null;
  let unrated: UnratedReason | null = null;
  if (both && game.moves.length < RATED_MIN_PLIES && game.reason !== 'checkmate') unrated = 'too-short';
  else if (earlier && earlier.today >= RATED_PAIR_LIMIT) unrated = 'pair-limit';

  const result: RecordedGame = { white: null, black: null, unrated };
  const writes: D1PreparedStatement[] = [];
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
  // Goes first: if the game is already there, this fails and undoes the whole batch.
  writes.unshift(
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
  await env.DB.batch(writes);
  return result;
}

async function findStored(env: Env, id: string): Promise<RecordedGame | null> {
  const g = await env.DB.prepare(
    'SELECT rated, white_before, white_after, black_before, black_after FROM games WHERE id = ?',
  )
    .bind(id)
    .first<{ rated: number; white_before: number; white_after: number; black_before: number; black_after: number }>();
  if (!g) return null;
  if (!g.rated) return { white: null, black: null, unrated: null };
  return {
    white: { before: g.white_before, after: g.white_after },
    black: { before: g.black_before, after: g.black_after },
    unrated: null,
  };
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
