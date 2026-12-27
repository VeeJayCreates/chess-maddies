import type { EngineLevel } from './levels';

/** Carries UCI text to and from Stockfish, wherever it is running. */
export interface EngineTransport {
  send(line: string): void;
  onLine(listener: (line: string) => void): () => void;
}

export interface SearchRequest {
  startFen: string;
  moves: string[];
  legalMoves: string[];
  level: EngineLevel;
}

export class SearchCancelled extends Error {
  constructor() {
    super('Search cancelled');
    this.name = 'SearchCancelled';
  }
}

export interface AnalysisRequest {
  startFen: string;
  moves: string[];
  depth: number;
  moveTimeMs: number;
  /** How many different first moves to look at. */
  lines: number;
}

export interface Candidate {
  move: string;
  /** For the side to move, in hundredths of a pawn. See MATE_SCORE. */
  score: number;
}

/** A forced mate in n moves scores this minus n, or minus this plus n when being mated. */
export const MATE_SCORE = 100_000;

/** Reads the move and score from an "info ... multipv N ... score ... pv ..." line. */
export function parseCandidate(line: string): (Candidate & { rank: number }) | null {
  if (/ (lowerbound|upperbound) /.test(line)) return null;
  const m = /^info .*?\bmultipv (\d+) .*?\bscore (cp|mate) (-?\d+) .*?\bpv (\S+)/.exec(line);
  if (!m) return null;
  const value = Number(m[3]);
  const score = m[2] === 'cp' ? value : value > 0 ? MATE_SCORE - value : -MATE_SCORE - value;
  return { rank: Number(m[1]), move: m[4]!, score };
}

/** Picks a move for the weaker levels: better moves are likelier, but not certain. */
export function pickWeakened(
  candidates: Candidate[],
  legalMoves: string[],
  weaken: NonNullable<EngineLevel['weaken']>,
  random: () => number,
): string | null {
  if (legalMoves.length > 0 && random() < weaken.blunder) {
    return legalMoves[Math.floor(random() * legalMoves.length)] ?? null;
  }
  if (candidates.length === 0) return null;
  const best = Math.max(...candidates.map((c) => c.score));
  const weights = candidates.map((c) => Math.exp((c.score - best) / weaken.spread));
  let roll = random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < candidates.length; i++) {
    roll -= weights[i]!;
    if (roll <= 0) return candidates[i]!.move;
  }
  return candidates[0]!.move;
}

/**
 * Talks UCI to Stockfish. Searches run one at a time: starting another, or calling cancel(),
 * stops the current one, and its late "bestmove" is never mistaken for the new answer.
 */
export class UciEngine {
  private ready: Promise<void> | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private generation = 0;
  private searching = false;

  constructor(
    private readonly transport: EngineTransport,
    private readonly options: { startupTimeoutMs?: number; graceMs?: number; random?: () => number } = {},
  ) {}

  init(): Promise<void> {
    this.ready ??= this.handshake().catch((e) => {
      this.ready = null;
      throw e;
    });
    return this.ready;
  }

  private async handshake() {
    const limit = this.options.startupTimeoutMs ?? 20_000;
    await this.request('uci', (l) => l === 'uciok', limit);
    await this.request('isready', (l) => l === 'readyok', limit);
  }

  cancel(): void {
    this.generation++;
    if (this.searching) this.transport.send('stop');
  }

  bestMove(request: SearchRequest): Promise<string> {
    return this.enqueue((mine) => this.choose(request, mine));
  }

  /** The best moves at full strength, best first. Empty if there is no legal move. */
  analyse({ startFen, moves, depth, moveTimeMs, lines }: AnalysisRequest): Promise<Candidate[]> {
    return this.enqueue(async (mine) => {
      const { found } = await this.search({ startFen, moves, depth, moveTimeMs, lines, skill: 20 }, mine);
      return [...found.entries()].sort(([a], [b]) => a - b).map(([, { move, score }]) => ({ move, score }));
    });
  }

  private enqueue<T>(work: (mine: number) => Promise<T>): Promise<T> {
    this.cancel();
    const mine = this.generation;
    const run = this.queue.then(() => work(mine));
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async search(req: AnalysisRequest & { skill: number }, mine: number) {
    const check = () => {
      if (mine !== this.generation) throw new SearchCancelled();
    };
    check();
    await this.init();
    check();

    const send = (l: string) => this.transport.send(l);
    send(`setoption name Skill Level value ${req.skill}`);
    send(`setoption name MultiPV value ${req.lines}`);
    send(`position fen ${req.startFen}${req.moves.length ? ` moves ${req.moves.join(' ')}` : ''}`);

    const found = new Map<number, Candidate>();
    this.searching = true;
    let line: string;
    try {
      line = await this.request(
        `go depth ${req.depth} movetime ${req.moveTimeMs}`,
        (l) => {
          const c = parseCandidate(l);
          if (c) found.set(c.rank, c);
          return l.startsWith('bestmove');
        },
        req.moveTimeMs + (this.options.graceMs ?? 10_000),
      );
    } catch (e) {
      // The engine may be wedged, so greet it again before the next search.
      this.ready = null;
      send('stop');
      throw e;
    } finally {
      this.searching = false;
    }
    check();
    return { line, found };
  }

  private async choose(req: SearchRequest, mine: number): Promise<string> {
    const { level, startFen, moves } = req;
    const { line, found } = await this.search(
      { startFen, moves, depth: level.depth, moveTimeMs: level.moveTimeMs, lines: level.weaken?.candidates ?? 1, skill: level.skill },
      mine,
    );
    const best = line.split(' ')[1] ?? '';
    const legal = new Set(req.legalMoves);
    const picked = level.weaken
      ? pickWeakened(
          [...found.values()].filter((c) => legal.has(c.move)),
          req.legalMoves,
          level.weaken,
          this.options.random ?? Math.random,
        )
      : null;
    const move = picked ?? best;
    if (!legal.has(move)) throw new Error(`Engine returned an illegal move: ${line}`);
    return move;
  }

  private request(command: string, done: (line: string) => boolean, timeoutMs: number) {
    return new Promise<string>((resolve, reject) => {
      const finish = () => {
        clearTimeout(timer);
        off();
      };
      const timer = setTimeout(() => {
        finish();
        reject(new Error(`Chess engine did not answer "${command}" in time`));
      }, timeoutMs);
      const off = this.transport.onLine((line) => {
        if (!done(line)) return;
        finish();
        resolve(line);
      });
      this.transport.send(command);
    });
  }
}
