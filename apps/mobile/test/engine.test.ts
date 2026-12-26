import { StandardGame } from '@chess/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LEVELS, levelById } from '../src/engine/levels';
import { parseCandidate, pickWeakened, SearchCancelled, UciEngine } from '../src/engine/uci-engine';
import { startShippedEngine } from './engine-page';

const request = (game: StandardGame, level: number) => ({
  startFen: game.initialFen,
  moves: game.uciMoves,
  legalMoves: game.legalUciMoves(),
  level: levelById(level),
});

describe('shipped Stockfish', () => {
  let host: Awaited<ReturnType<typeof startShippedEngine>>;
  let engine: UciEngine;
  beforeAll(async () => {
    host = await startShippedEngine();
    engine = new UciEngine(host.transport);
    await Promise.race([engine.init(), host.failed]);
  }, 30_000);
  afterAll(() => host.stop());

  it.each(LEVELS.map((l) => [l.name, l.id]))('%s plays only legal moves', async (_n, id) => {
    const game = new StandardGame();
    for (let i = 0; i < 6; i++) {
      const uci = await engine.bestMove(request(game, id as number));
      expect(game.legalUciMoves()).toContain(uci);
      game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] as 'q' | undefined });
    }
  }, 30_000);

  it('finds mate in one at the top level', async () => {
    const game = new StandardGame('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1');
    expect(await engine.bestMove(request(game, 8))).toBe('a1a8');
  });

  it('gives a promotion piece when it promotes', async () => {
    // Any other move lets the king take the pawn, so waiting is never as good.
    const game = new StandardGame('8/P1k5/8/8/8/8/8/K7 w - - 0 1');
    expect(await engine.bestMove(request(game, 8))).toMatch(/^a7a8[qr]$/);
  });

  it('drops a cancelled search and answers the next one correctly', async () => {
    const first = engine.bestMove(request(new StandardGame(), 8));
    const gone = expect(first).rejects.toBeInstanceOf(SearchCancelled);
    await new Promise((r) => setTimeout(r, 60));
    const second = await engine.bestMove(request(new StandardGame('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1'), 8));
    await gone;
    expect(second).toBe('a1a8');
  });
});

describe('engine protocol', () => {
  it('reads scores and mates', () => {
    expect(parseCandidate('info depth 3 seldepth 3 multipv 2 score cp -31 nodes 9 pv d2d4 d7d5')).toEqual({ rank: 2, move: 'd2d4', score: -31 });
    expect(parseCandidate('info depth 3 multipv 1 score mate 2 nodes 9 pv a1a8')!.score).toBeGreaterThan(90_000);
    expect(parseCandidate('info depth 3 multipv 1 score mate -2 nodes 9 pv a1a8')!.score).toBeLessThan(-90_000);
    expect(parseCandidate('info string hello')).toBeNull();
  });
  it('weakening prefers better moves but can blunder', () => {
    const c = [{ move: 'a', score: 100 }, { move: 'b', score: 0 }];
    expect(pickWeakened(c, ['x'], { candidates: 2, spread: 50, blunder: 0 }, () => 0.5)).toBe('a');
    expect(pickWeakened(c, ['x'], { candidates: 2, spread: 50, blunder: 0 }, () => 0.99)).toBe('b');
    expect(pickWeakened(c, ['x'], { candidates: 2, spread: 50, blunder: 0.5 }, () => 0.1)).toBe('x');
  });
  it('reports an engine that never answers, then recovers', async () => {
    const listeners = new Set<(l: string) => void>();
    let alive = false;
    const engine = new UciEngine(
      {
        send: (l) => {
          if (!alive) return;
          const reply = l === 'uci' ? 'uciok' : l === 'isready' ? 'readyok' : l.startsWith('go') ? 'bestmove e2e4' : null;
          if (reply) queueMicrotask(() => [...listeners].forEach((f) => f(reply)));
        },
        onLine: (f) => (listeners.add(f), () => listeners.delete(f)),
      },
      { startupTimeoutMs: 30, graceMs: 30 },
    );
    await expect(engine.bestMove(request(new StandardGame(), 6))).rejects.toThrow(/in time/);
    alive = true;
    expect(await engine.bestMove(request(new StandardGame(), 6))).toBe('e2e4');
  });
});
