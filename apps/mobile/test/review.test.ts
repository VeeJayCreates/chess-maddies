import { StandardGame } from '@chess/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MATE_SCORE, UciEngine } from '../src/engine/uci-engine';
import { explain, replay, review, tally, verdictFor } from '../src/learn/review';
import { startShippedEngine } from './engine-page';

const saved = (moves: string) => ({ ...new StandardGame().save(), moves: moves.split(' ') });

describe('judging moves', () => {
  it('cares about swings that matter', () => {
    expect(verdictFor(20, 10)).toBeNull();
    expect(verdictFor(0, -120)).toBe('inaccuracy');
    expect(verdictFor(50, -500)).toBe('blunder');
    // Still completely winning.
    expect(verdictFor(1500, 900)).toBeNull();
  });
  it('explains them in words', () => {
    expect(explain(0, -(MATE_SCORE - 1), 'w')).toBe('This lets Black force checkmate next move.');
    expect(explain(MATE_SCORE - 3, 200, 'b')).toBe('There was a forced checkmate in 3 moves.');
    expect(explain(0, -300, 'w')).toContain('a knight or bishop');
  });
  it('refuses a damaged game', () => {
    expect(replay(saved('e2e4 e2e4'))).toBeNull();
  });
});

describe('with the shipped engine', () => {
  let host: Awaited<ReturnType<typeof startShippedEngine>>;
  let engine: UciEngine;
  beforeAll(async () => {
    host = await startShippedEngine();
    engine = new UciEngine(host.transport);
    await engine.init();
  }, 30_000);
  afterAll(() => host.stop());

  it("finds the move that lost Fool's Mate, and what to play instead", async () => {
    const game = replay(saved('f2f3 e7e5 g2g4 d8h4'))!;
    const steps: number[] = [];
    const moves = await review(game, new StandardGame().initialFen, engine, (done) => steps.push(done));
    expect(moves[2]).toMatchObject({ verdict: 'blunder', note: 'This lets Black force checkmate next move.' });
    expect(moves[2]!.better!.uci).not.toBe('g2g4');
    expect(moves[3]!.verdict).toBeNull();
    expect(steps).toEqual([1, 2, 3, 4, 5]);
    expect(tally(moves)).toContain('1 blunder');
  }, 30_000);

  it('notices a queen given away, and a missed mate', async () => {
    const queen = await review(replay(saved('e2e4 e7e5 d1h5 b8c6 h5f7 e8f7'))!, new StandardGame().initialFen, engine, () => {});
    expect(queen[4]).toMatchObject({ verdict: 'blunder' });
    const missed = await review(replay(saved('e2e4 e7e5 f1c4 b8c6 d1h5 g8f6 a2a3'))!, new StandardGame().initialFen, engine, () => {});
    expect(missed[6]).toMatchObject({ note: 'There was a forced checkmate next move.', better: { san: 'Qxf7#' } });
    expect(missed[5]!.verdict).toBe('blunder');
  }, 30_000);
});
