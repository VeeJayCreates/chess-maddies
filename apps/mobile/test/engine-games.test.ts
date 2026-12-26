// Whole games, kept apart from engine.test.ts so the two run in parallel.
import { StandardGame } from '@chess/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { levelById } from '../src/engine/levels';
import { UciEngine } from '../src/engine/uci-engine';
import { ComputerGame } from '../src/game/computer-game';
import { STANDARD_RULES } from '../src/game/rules';
import { startShippedEngine } from './engine-page';

const request = (game: StandardGame, level: number) => ({
  startFen: game.initialFen,
  moves: game.uciMoves,
  legalMoves: game.legalUciMoves(),
  level: levelById(level),
});

describe('whole games with the shipped Stockfish', () => {
  let host: Awaited<ReturnType<typeof startShippedEngine>>;
  let engine: UciEngine;
  beforeAll(async () => {
    host = await startShippedEngine();
    engine = new UciEngine(host.transport);
    await Promise.race([engine.init(), host.failed]);
  }, 30_000);
  afterAll(() => host.stop());

  it('stronger levels beat weaker ones', async () => {
    let score = 0;
    for (const strongSide of ['w', 'b'] as const) {
      const game = new StandardGame();
      while (!game.result().over && game.moveCount < 160) {
        const uci = await engine.bestMove(request(game, game.turn === strongSide ? 6 : 1));
        game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] as 'q' | undefined });
      }
      const r = game.result();
      if (r.over && r.winner === strongSide) score++;
    }
    expect(score).toBe(2);
  }, 60_000);

  it('plays a whole game through the app controller', async () => {
    const game = new ComputerGame(STANDARD_RULES, 'w', 2, undefined, 0);
    const detach = game.attach(engine);
    const settled = () =>
      new Promise<void>((resolve) => {
        const look = () => {
          const s = game.getState();
          if (!s.thinking) (off(), resolve());
        };
        const off = game.subscribe(look);
        queueMicrotask(look);
      });
    for (let i = 0; i < 40 && !game.getState().snapshot.result.over; i++) {
      const pick = Object.keys(game.getState().snapshot.pieces).find((s) => game.destinations(s).length)!;
      const to = game.destinations(pick)[0]!;
      const move = game.needsPromotion(pick, to) ? { from: pick, to, promotion: 'q' as const } : { from: pick, to };
      expect(game.playerMove(move)).toBe(true);
      await settled();
      expect(game.getState().engineError).toBeNull();
    }
    expect(game.getState().snapshot.moves.length).toBeGreaterThan(6);
    detach();
  }, 60_000);
});
