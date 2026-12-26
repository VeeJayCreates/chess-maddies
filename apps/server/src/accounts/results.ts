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
import type { Sql } from '../db';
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
 * Stores a finished game and moves the ratings. Must run in a transaction, so it's all or nothing.
 * Calling it again for the same game returns what was stored the first time.
 */
export async function recordGame(sql: Sql, game: FinishedGame): Promise<RecordedGame> {
  const stored = await findStored(sql, game.id);
  if (stored) return stored;

  // An account can be deleted while its last game is still going. Locking the rest, always in the
  // same order, keeps two games by one player from changing a rating at the same moment.
  const ids = [game.white, game.black].filter((id) => id !== null);
  const found = await sql.rows<{ id: string }>('SELECT id FROM users WHERE id = ANY($1) ORDER BY id FOR UPDATE', [ids]);
  const exists = (id: string | null) => (found.some((u) => u.id === id) ? id : null);
  const white = exists(game.white);
  const black = exists(game.black);
  const both = game.rated && white !== null && black !== null && white !== black;
  const earlier = both ? await gamesBetween(sql, white, black, game.endedAt - DAY) : null;
  let unrated: UnratedReason | null = null;
  if (both && game.moves.length < RATED_MIN_PLIES && game.reason !== 'checkmate') unrated = 'too-short';
  else if (earlier && earlier.today >= RATED_PAIR_LIMIT) unrated = 'pair-limit';

  const result: RecordedGame = { white: null, black: null, unrated };
  if (both && !unrated) {
    const w = await statsOf(sql, white, game.mode);
    const b = await statsOf(sql, black, game.mode);
    const score = game.winner === null ? 0.5 : game.winner === 'w' ? 1 : 0;
    result.white = { before: w.rating, after: newRating(w.rating, b.rating, score, w.games) };
    result.black = { before: b.rating, after: newRating(b.rating, w.rating, (1 - score) as 0 | 0.5 | 1, b.games) };
    const newOpponent = earlier!.ever === 0 ? 1 : 0;
    const update = (id: string, rating: number, s: number) =>
      sql.run(
        `INSERT INTO ratings AS r (user_id, mode, rating, games, wins, losses, draws, opponents)
         VALUES ($1, $2, $3, 1, $4, $5, $6, $7)
         ON CONFLICT (user_id, mode) DO UPDATE SET
           rating = excluded.rating, games = r.games + 1, wins = r.wins + excluded.wins,
           losses = r.losses + excluded.losses, draws = r.draws + excluded.draws,
           opponents = r.opponents + excluded.opponents`,
        [id, game.mode, rating, +(s === 1), +(s === 0), +(s === 0.5), newOpponent],
      );
    await update(white, result.white.after, score);
    await update(black, result.black.after, 1 - score);
  }
  await sql.run(
    `INSERT INTO games (id, mode, white_id, black_id, winner, reason, moves, ply, rated,
       white_before, white_after, black_before, black_after, ended_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
    [
      game.id, game.mode, white, black, game.winner, game.reason, game.moves.join(' '), game.moves.length,
      result.white !== null, result.white?.before ?? null, result.white?.after ?? null,
      result.black?.before ?? null, result.black?.after ?? null, game.endedAt,
    ],
  );
  return result;
}

async function findStored(sql: Sql, id: string): Promise<RecordedGame | null> {
  const g = await sql.one<{ rated: boolean; white_before: number; white_after: number; black_before: number; black_after: number }>(
    'SELECT rated, white_before, white_after, black_before, black_after FROM games WHERE id = $1',
    [id],
  );
  if (!g) return null;
  if (!g.rated) return { white: null, black: null, unrated: null };
  return {
    white: { before: g.white_before, after: g.white_after },
    black: { before: g.black_before, after: g.black_after },
    unrated: null,
  };
}

/** How many rated games these two have played, ever and recently. Playing one friend over and over proves little. */
async function gamesBetween(sql: Sql, a: string, b: string, since: number) {
  const row = await sql.one<{ ever: number; today: number }>(
    `SELECT count(*) AS ever, count(*) FILTER (WHERE ended_at > $3) AS today FROM games
     WHERE rated AND ((white_id = $1 AND black_id = $2) OR (white_id = $2 AND black_id = $1))`,
    [a, b, since],
  );
  return row!;
}
