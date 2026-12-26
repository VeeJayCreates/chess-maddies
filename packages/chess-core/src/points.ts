import { Chess } from 'chess.js';
import { parseUci } from './standard-game';
import { otherColor, type Color, type GameResult } from './types';

export type ComputerMode = 'standard' | 'mini';

/** Points for beating each level. A draw earns half and a loss nothing. */
const COMPUTER_LEVELS: Record<ComputerMode, number> = { standard: 8, mini: 3 };
export const ONLINE_WIN_POINTS = 50;
/** The most that games against the computer can earn in a day, so nobody climbs by repeating them. */
export const DAILY_COMPUTER_POINTS = 500;
/** Longer than any real game against the computer. */
const MAX_PLIES = 600;

/** A finished game against the computer, as the app sends it to be counted. */
export interface ComputerGameRecord {
  /** Made up by the phone, so sending the same game twice counts once. */
  id: string;
  mode: ComputerMode;
  level: number;
  you: Color;
  moves: string[];
  endedAt: number;
}

const share = (full: number, result: GameResult, you: Color) =>
  !result.over ? 0 : result.winner === you ? full : result.winner === null ? full / 2 : 0;

export const onlinePoints = (result: GameResult, you: Color) => share(ONLINE_WIN_POINTS, result, you);

export function computerPoints(mode: ComputerMode, level: number, result: GameResult, you: Color): number {
  return Number.isInteger(level) && level >= 1 && level <= COMPUTER_LEVELS[mode] ? share(level * 10, result, you) : 0;
}

export const dayOf = (at: number) => Math.floor(at / 86_400_000);

/** Checks the shape of a game sent by a phone. Whether its moves are legal is a separate question. */
export function parseComputerGame(value: unknown, now: number): ComputerGameRecord | null {
  if (typeof value !== 'object' || value === null) return null;
  const { id, mode, level, you, moves, endedAt } = value as Record<string, unknown>;
  if (typeof id !== 'string' || !/^[0-9a-f]{16}$/.test(id)) return null;
  if (mode !== 'standard' && mode !== 'mini') return null;
  if (you !== 'w' && you !== 'b') return null;
  if (typeof level !== 'number' || !Number.isInteger(level) || level < 1 || level > COMPUTER_LEVELS[mode]) return null;
  if (!Array.isArray(moves) || moves.length === 0 || moves.length > MAX_PLIES) return null;
  if (!moves.every((m) => typeof m === 'string' && m.length <= 5)) return null;
  // Phones' clocks are often a little fast.
  if (typeof endedAt !== 'number' || !Number.isFinite(endedAt) || endedAt < 0 || endedAt > now + 86_400_000) return null;
  return { id, mode, level, you, moves: moves as string[], endedAt: Math.min(Math.floor(endedAt), now) };
}

/** The parts of chess.js that make moves without also writing them out, which is most of the work. */
interface QuickChess {
  _moves(options: { square: string; legal: true }): { to: number; promotion?: string }[];
  _makeMove(move: object): void;
  _incPositionCount(): void;
}
/** chess.js numbers the squares from a8, sixteen to a row. */
const squareNumber = (name: string) => (8 - Number(name[1])) * 16 + name.charCodeAt(0) - 97;

/**
 * Plays standard moves from the start and says how the game ended, or null if one was illegal.
 * It has to be quick: the server's free plan allows about 10 ms for a whole request.
 */
export function replayStandard(moves: readonly string[]): GameResult | null {
  const chess = new Chess();
  const quick = chess as unknown as QuickChess;
  for (const uci of moves) {
    const move = parseUci(uci);
    if (!move) return null;
    const to = squareNumber(move.to);
    const legal = quick._moves({ square: move.from, legal: true }).find((m) => m.to === to && m.promotion === move.promotion);
    if (!legal) return null;
    quick._makeMove(legal);
    quick._incPositionCount();
  }
  if (chess.isCheckmate()) return { over: true, winner: otherColor(chess.turn()), reason: 'checkmate' };
  if (chess.isStalemate()) return { over: true, winner: null, reason: 'stalemate' };
  if (chess.isInsufficientMaterial()) return { over: true, winner: null, reason: 'insufficient-material' };
  if (chess.isThreefoldRepetition()) return { over: true, winner: null, reason: 'threefold-repetition' };
  if (chess.isDrawByFiftyMoves()) return { over: true, winner: null, reason: 'fifty-move-rule' };
  return { over: false };
}
