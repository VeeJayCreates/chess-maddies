import { moveToUci } from './mini-game';
import { fromOf, Position, promotionOf, toOf, type Move } from './position';

export interface MiniLevel {
  id: number;
  name: string;
  blurb: string;
  depth: number;
  /** Time to think. The search deepens until this runs out or it reaches `depth`. */
  ms: number;
  /** Picks at random among moves this close to the best, in hundredths of a pawn. */
  slack: number;
  /** Chance of playing any legal move at all. */
  blunder: number;
}

export const MINI_LEVELS: readonly MiniLevel[] = [
  { id: 1, name: 'Easy', blurb: 'Makes plenty of mistakes', depth: 1, ms: 200, slack: 120, blunder: 0.25 },
  { id: 2, name: 'Medium', blurb: 'Sees short tactics', depth: 3, ms: 600, slack: 25, blunder: 0 },
  { id: 3, name: 'Hard', blurb: 'Thinks as far ahead as it can', depth: 12, ms: 1200, slack: 6, blunder: 0 },
];
export const miniLevelById = (id: number) => MINI_LEVELS.find((l) => l.id === id) ?? MINI_LEVELS[1]!;

const WORTH = [0, 100, 300, 310, 500, 900, 0];
const MATE = 100_000;
/** Central squares are worth a little more to most pieces. */
const CENTRE = Array.from({ length: 25 }, (_, s) => 4 - Math.abs((s % 5) - 2) - Math.abs(Math.floor(s / 5) - 2));
const SLICE_MS = 10;

class OutOfTime extends Error {}

const pause = () => new Promise<void>((r) => setTimeout(r, 0));
const now = () => Date.now();

/**
 * A small chess engine in plain TypeScript. It shares a thread with the screen, so it works in
 * short slices and lets the app draw in between.
 */
export async function chooseMove(
  fen: string,
  history: readonly string[],
  level: MiniLevel,
  options: { random?: () => number; cancelled?: () => boolean } = {},
): Promise<string | null> {
  const { random = Math.random, cancelled = () => false } = options;
  const position = Position.fromFen(fen);
  const legal = position.legalMoves();
  if (legal.length === 0) return null;
  if (random() < level.blunder) return moveToUci(legal[Math.floor(random() * legal.length)]!);
  if (legal.length === 1) return moveToUci(legal[0]!);

  const search = new Search(position, new Set(history), now() + level.ms, cancelled);

  let ranked = legal.map((move) => ({ move, score: 0 }));
  for (let depth = 1; depth <= level.depth; depth++) {
    const scores: typeof ranked = [];
    let best = -Infinity;
    try {
      for (const { move } of ranked) {
        position.make(move);
        const score = -(await search.runInSlices(depth - 1, -Infinity, -(best - level.slack - 1), 1));
        position.unmake();
        scores.push({ move, score });
        best = Math.max(best, score);
      }
    } catch (e) {
      // The search stopped part way through a line. Keep the last depth that finished.
      if (!(e instanceof OutOfTime)) throw e;
      if (cancelled()) return null;
      break;
    }
    ranked = scores.sort((a, b) => b.score - a.score);
    if (Math.abs(best) > MATE - 100) break;
  }
  // A slower mate or a faster loss is never "about as good".
  const top = ranked[0]!.score;
  const slack = Math.abs(top) > MATE - 100 ? 0 : level.slack;
  const good = ranked.filter((r) => r.score >= top - slack);
  return moveToUci(good[Math.floor(random() * good.length)]!.move);
}

class Search {
  private nodes = 0;
  private sliceEnd = now() + SLICE_MS;

  constructor(
    private readonly p: Position,
    /** Positions already seen in the game. Going back to one is treated as a draw. */
    private readonly seen: Set<string>,
    private readonly deadline: number,
    private readonly cancelled: () => boolean,
  ) {}

  private quickResult(ply: number): number | null {
    if (this.p.halfmoves >= 100 || this.p.insufficientMaterial()) return 0;
    return ply <= 2 && this.seen.has(this.p.key()) ? 0 : null;
  }

  /** The same search as `run`, but it lets the screen draw between small pieces of work. */
  async runInSlices(depth: number, alpha: number, beta: number, ply: number): Promise<number> {
    if (now() >= this.sliceEnd) {
      await pause();
      if (this.cancelled()) throw new OutOfTime();
      this.sliceEnd = now() + SLICE_MS;
    }
    if (depth <= 1) return this.run(depth, alpha, beta, ply);
    const quick = this.quickResult(ply);
    if (quick !== null) return quick;
    const check = this.p.inCheck();
    const moves = this.order(this.p.legalMoves());
    if (moves.length === 0) return check ? -MATE + ply : 0;
    let best = -Infinity;
    for (const move of moves) {
      this.p.make(move);
      const next = check && ply < 16 ? depth : depth - 1;
      const score = -(await this.runInSlices(next, -beta, -Math.max(alpha, best), ply + 1));
      this.p.unmake();
      if (score > best) best = score;
      if (best >= beta) break;
    }
    return best;
  }

  /** Alpha-beta. The score is from the point of view of the side to move. */
  private run(depth: number, alpha: number, beta: number, ply: number): number {
    if ((++this.nodes & 63) === 0 && now() > this.deadline) throw new OutOfTime();
    const quick = this.quickResult(ply);
    if (quick !== null) return quick;
    const check = this.p.inCheck();
    if (depth <= 0 && !check) return this.settle(alpha, beta, ply);
    const moves = this.order(this.p.legalMoves());
    if (moves.length === 0) return check ? -MATE + ply : 0;
    let best = -Infinity;
    for (const move of moves) {
      this.p.make(move);
      // Being in check doesn't use up depth, but only for so long.
      const score = -this.run(check && ply < 16 ? depth : depth - 1, -beta, -Math.max(alpha, best), ply + 1);
      this.p.unmake();
      if (score > best) best = score;
      if (best >= beta) break;
    }
    return best;
  }

  /** Plays out captures, so the score isn't taken half way through an exchange. */
  private settle(alpha: number, beta: number, ply: number): number {
    let best = this.evaluate();
    if (best >= beta || ply > 24) return best;
    const captures = this.p.legalMoves(true);
    if (captures.length === 0 && this.p.legalMoves().length === 0) return 0;
    for (const move of this.order(captures)) {
      this.p.make(move);
      const mated = this.p.inCheck() && this.p.legalMoves().length === 0;
      const score = mated ? MATE - ply - 1 : -this.settle(-beta, -Math.max(alpha, best), ply + 1);
      this.p.unmake();
      if (score > best) best = score;
      if (best >= beta) break;
    }
    return best;
  }

  /** Best captures first: finding a strong move early lets the search skip the rest. */
  private order(moves: Move[]): Move[] {
    const { board } = this.p;
    const rank = (m: Move) => {
      const taken = Math.abs(board[toOf(m)]!);
      return (taken ? WORTH[taken]! * 10 - WORTH[Math.abs(board[fromOf(m)]!)]! + 1000 : 0) + WORTH[promotionOf(m)]!;
    };
    return moves.map((m) => [rank(m), m] as const).sort((a, b) => b[0] - a[0]).map(([, m]) => m);
  }

  private evaluate(): number {
    let score = 0;
    let heavy = 0;
    for (let sq = 0; sq < 25; sq++) {
      const piece = this.p.board[sq]!;
      if (piece === 0) continue;
      const type = Math.abs(piece);
      const side = piece > 0 ? 1 : -1;
      if (type >= 4 && type <= 5) heavy++;
      if (type === 1) {
        const advanced = side === 1 ? Math.floor(sq / 5) - 1 : 3 - Math.floor(sq / 5);
        score += side * (WORTH[1]! + advanced * advanced * 14 + CENTRE[sq]! * 2);
      } else if (type !== 6) score += side * (WORTH[type]! + CENTRE[sq]! * (type === 2 ? 9 : 4));
    }
    // With the big pieces gone the king is safer in the middle.
    if (heavy <= 1) score += 8 * (CENTRE[this.p.kingSquare(1)]! - CENTRE[this.p.kingSquare(-1)]!);
    return this.p.turn * score;
  }
}
