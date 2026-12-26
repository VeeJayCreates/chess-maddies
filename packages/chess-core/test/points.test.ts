import { describe, expect, it } from 'vitest';
import { computerPoints, onlinePoints, parseComputerGame, parseUci, replayStandard, StandardGame, type GameResult } from '../src';

const won: GameResult = { over: true, winner: 'w', reason: 'checkmate' };
const drawn: GameResult = { over: true, winner: null, reason: 'stalemate' };

describe('points', () => {
  it('grow with the level, halve for a draw and are nothing for a loss', () => {
    expect([1, 3, 8].map((l) => computerPoints('standard', l, won, 'w'))).toEqual([10, 30, 80]);
    expect(computerPoints('standard', 3, drawn, 'b')).toBe(15);
    expect(computerPoints('standard', 3, won, 'b')).toBe(0);
    expect(computerPoints('mini', 3, won, 'w')).toBe(30);
    expect([0, 4, 1.5, NaN].map((l) => computerPoints('mini', l, won, 'w'))).toEqual([0, 0, 0, 0]);
    expect([onlinePoints(won, 'w'), onlinePoints(drawn, 'w'), onlinePoints(won, 'b'), onlinePoints({ over: false }, 'w')]).toEqual([50, 25, 0, 0]);
  });

  it('only come from games that could really have been played', () => {
    expect(replayStandard('f2f3 e7e5 g2g4 d8h4'.split(' '))).toEqual({ over: true, winner: 'b', reason: 'checkmate' });
    expect(replayStandard(['e2e4'])).toEqual({ over: false });
    expect(replayStandard(['e2e5'])).toBeNull();
    // Nothing can follow checkmate.
    expect(replayStandard('f2f3 e7e5 g2g4 d8h4 a2a3'.split(' '))).toBeNull();
    const good = { id: '0123456789abcdef', mode: 'standard', level: 3, you: 'w', moves: ['e2e4'], endedAt: 5 };
    expect(parseComputerGame(good, 10)).toEqual(good);
    expect(parseComputerGame({ ...good, endedAt: 20 }, 10)!.endedAt).toBe(10);
    for (const bad of [null, 'x', { ...good, moves: [] }, { ...good, moves: [5] }, { ...good, moves: Array(601).fill('e2e4') }, { ...good, you: 'x' }]) {
      expect(parseComputerGame(bad, 10)).toBeNull();
    }
  });

  /** A game of random legal moves. */
  function random(seed: number, plies: number) {
    const game = new StandardGame();
    while (game.moveCount < plies && !game.result().over) {
      const legal = game.legalUciMoves();
      const uci = legal[(seed = (seed * 48271) % 2147483647) % legal.length]!;
      game.move(parseUci(uci)!);
    }
    return game;
  }

  it('agree with the full rules, which the quick replay skips parts of', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const game = random(seed, 250);
      expect(replayStandard(game.uciMoves), `seed ${seed}`).toEqual(game.result());
    }
  });

  it('are worked out within the time the server allows', () => {
    const { uciMoves } = random(5, 160);
    for (let i = 0; i < 5; i++) replayStandard(uciMoves);
    const start = Date.now();
    for (let i = 0; i < 20; i++) replayStandard(uciMoves);
    expect((Date.now() - start) / 20).toBeLessThan(8);
  });
});
