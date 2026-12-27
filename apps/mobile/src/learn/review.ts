import { parseUci, PracticeBoard, type Color, type GameSnapshot, type PlayedMove, type SavedGame } from '@chess/core';
import { MATE_SCORE, type AnalysisRequest, type Candidate } from '../engine/uci-engine';

export type Verdict = 'blunder' | 'mistake' | 'inaccuracy';

export interface ReviewedMove {
  move: PlayedMove;
  verdict: Verdict | null;
  /** What the engine would have played instead, when that was clearly better. */
  better: PlayedMove | null;
  note: string;
}

type Position = Pick<GameSnapshot, 'pieces' | 'lastMove' | 'checkSquare'>;

export interface Replay {
  /** Before the first move, then after each one. */
  positions: Position[];
  moves: PlayedMove[];
  fens: string[];
}

export function replay(game: SavedGame): Replay | null {
  try {
    const board = new PracticeBoard(game.startFen);
    const out: Replay = { positions: [board.position()], moves: [], fens: [board.fen] };
    for (const uci of game.moves) {
      const input = parseUci(uci);
      const move = input && board.move(input);
      if (!move) return null;
      out.moves.push(move);
      out.positions.push(board.position());
      out.fens.push(board.fen);
    }
    return out;
  } catch {
    return null;
  }
}

/** The chance of winning, 0 to 100, that a score is worth. A pawn matters less once a game is decided. */
export const winChance = (score: number) => 100 / (1 + Math.exp(-0.0037 * Math.max(-1500, Math.min(1500, score))));

export function verdictFor(before: number, after: number): Verdict | null {
  const lost = winChance(before) - winChance(after);
  return lost >= 28 ? 'blunder' : lost >= 18 ? 'mistake' : lost >= 10 ? 'inaccuracy' : null;
}

const NAME: Record<Color, string> = { w: 'White', b: 'Black' };
const DECIDED = MATE_SCORE / 2;
const inMoves = (score: number) => {
  const n = MATE_SCORE - Math.abs(score);
  return n <= 1 ? 'next move' : `in ${n} moves`;
};

/** Says in plain words what a move cost. Both scores are for the player who made it. */
export function explain(before: number, after: number, by: Color): string {
  const them = NAME[by === 'w' ? 'b' : 'w'];
  if (after < -DECIDED) return `This lets ${them} force checkmate ${inMoves(after)}.`;
  if (before > DECIDED) return `There was a forced checkmate ${inMoves(before)}.`;
  const pawns = (before - after) / 100;
  const worth = pawns < 1.5 ? 'a pawn' : pawns < 2.6 ? 'two pawns' : pawns < 4.2 ? 'a knight or bishop' : pawns < 7 ? 'a rook' : 'a queen';
  return `It cost about as much as losing ${worth}.`;
}

interface Analyst {
  analyse(request: AnalysisRequest): Promise<Candidate[]>;
}

/** Goes through a whole game with the engine, saying how far it has got. Rejects if the engine is cancelled. */
export async function review(game: Replay, startFen: string, engine: Analyst, onProgress: (done: number, total: number) => void): Promise<ReviewedMove[]> {
  const total = game.fens.length;
  const looked: { score: number; best: string | null }[] = [];
  for (let i = 0; i < total; i++) {
    const board = new PracticeBoard(game.fens[i]!);
    if (board.legalMoves().length === 0) {
      looked.push({ score: game.positions[i]!.checkSquare ? -MATE_SCORE : 0, best: null });
    } else {
      const moves = game.moves.slice(0, i).map((m) => m.uci);
      const [first] = await engine.analyse({ startFen, moves, depth: 12, moveTimeMs: 400, lines: 1 });
      if (!first) throw new Error('No answer from the engine');
      looked.push({ score: first.score, best: first.move });
    }
    onProgress(i + 1, total);
  }
  return game.moves.map((move, i) => {
    const { score: before, best } = looked[i]!;
    const after = -looked[i + 1]!.score;
    const verdict = best === move.uci ? null : verdictFor(before, after);
    const better = verdict && best ? new PracticeBoard(game.fens[i]!).move(parseUci(best)!) : null;
    return { move, verdict, better, note: verdict ? explain(before, after, move.color) : '' };
  });
}

/** "3 blunders, 1 mistake", or null if there was nothing to mention. */
export function tally(moves: readonly ReviewedMove[]): string | null {
  const parts = ([['blunder', 'blunders'], ['mistake', 'mistakes'], ['inaccuracy', 'inaccuracies']] as const).flatMap(([one, many]) => {
    const n = moves.filter((m) => m.verdict === one).length;
    return n === 0 ? [] : [`${n} ${n === 1 ? one : many}`];
  });
  return parts.length ? parts.join(', ') : null;
}
