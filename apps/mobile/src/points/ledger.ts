import { computerPoints, DAILY_COMPUTER_POINTS, dayOf, type ComputerGameRecord, type GameResult } from '@chess/core';

/** Points this phone knows about that aren't in an account yet. */
export interface Ledger {
  /** Wins and draws against the computer that the server hasn't counted. */
  games: (ComputerGameRecord & { points: number })[];
  /** What online games earned without an account. The server has its own record of these. */
  online: { id: string; points: number }[];
  /** For the daily limit. */
  day: number;
  today: number;
}

export const EMPTY: Ledger = { games: [], online: [], day: 0, today: 0 };

/** Saved data can be old or damaged, and must never stop a game. */
export const readLedger = (saved: Partial<Ledger> | null): Ledger =>
  Array.isArray(saved?.games) && Array.isArray(saved.online) ? { ...EMPTY, ...saved } : EMPTY;

export const waiting = (l: Ledger) => l.games.reduce((n, g) => n + g.points, 0);
export const guestOnline = (l: Ledger) => l.online.reduce((n, g) => n + g.points, 0);

/** Counts a finished game against the computer, and says what it earned. */
export function addComputerGame(l: Ledger, game: ComputerGameRecord, result: GameResult): { ledger: Ledger; points: number; limited: boolean } {
  const full = computerPoints(game.mode, game.level, result, game.you);
  const day = dayOf(game.endedAt);
  const today = l.day === day ? l.today : 0;
  const points = Math.min(full, Math.max(0, DAILY_COMPUTER_POINTS - today));
  const ledger = points === 0 ? l : { ...l, day, today: today + points, games: [...l.games, { ...game, points }] };
  return { ledger, points, limited: points < full };
}

export const addOnlineGame = (l: Ledger, id: string, points: number): Ledger =>
  points === 0 || l.online.some((g) => g.id === id) ? l : { ...l, online: [...l.online, { id, points }] };

/** Reassures someone who has played as a guest. */
export const kept = (points: number) =>
  points > 0 ? `You've earned ${points} points on this phone. Sign in and they'll be added to your account. ` : '';
