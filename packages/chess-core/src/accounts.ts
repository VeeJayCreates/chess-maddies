import type { Color, EndReason } from './types';

/** Each kind of chess keeps its own rating. */
export type RatingMode = 'standard';

export const USERNAME = /^[A-Za-z0-9_]{3,20}$/;
/** A piece and one of six colours, such as "n3". */
export const AVATAR = /^[kqrbnp][0-5]$/;

/** Only games at least this long count, unless they end in checkmate. */
export const RATED_MIN_PLIES = 10;
/** Rated games between the same two people in 24 hours. The rest are casual. */
export const RATED_PAIR_LIMIT = 3;
export const LEADERBOARD_SIZE = 500;

export interface PlayerCard {
  name: string;
  avatar: string;
  rating: number;
}

export interface RatingChange {
  before: number;
  after: number;
}

export type UnratedReason = 'too-short' | 'pair-limit';

export interface Stats {
  rating: number;
  games: number;
  wins: number;
  losses: number;
  draws: number;
  opponents: number;
}

export interface City {
  id: number;
  name: string;
  country: string;
}

export interface Me {
  username: string;
  avatar: string;
  email: string | null;
  /** From every finished game, unlike the rating. */
  points: number;
  stats: Record<RatingMode, Stats>;
  /** Set only while the player has chosen to appear on leaderboards. */
  city: City | null;
}

export interface GameRecord {
  id: string;
  you: Color;
  opponent: { name: string; avatar: string } | null;
  winner: Color | null;
  reason: EndReason;
  moves: number;
  rated: RatingChange | null;
  endedAt: number;
}

export type LeaderboardScope = 'nearby' | 'country' | 'world';

export interface LeaderboardEntry {
  rank: number;
  name: string;
  avatar: string;
  points: number;
  /** Null until they have played a rated game. */
  rating: number | null;
  you: boolean;
}

export type AccountError =
  | 'signed-out'
  | 'bad-request'
  | 'bad-email'
  | 'bad-code'
  | 'google-failed'
  | 'wait'
  | 'busy'
  | 'not-available'
  | 'username-invalid'
  | 'username-taken'
  | 'username-blocked'
  | 'no-city'
  | 'not-found';
