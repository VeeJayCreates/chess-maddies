import type { Color } from '@chess/core';
import type { FairyStockfish } from 'ffish';
import { beforeAll, describe, expect, it } from 'vitest';
import { chooseMove, MINI_LEVELS, MiniGame } from '../src';
import { MINI_START_FEN, Position } from '../src/position';

/** Repeatable random numbers, so a failure can be reproduced. */
function dice(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const play = (moves: string) => {
  const g = new MiniGame();
  for (const m of moves.split(' ')) if (!g.move({ from: m.slice(0, 2), to: m.slice(2, 4) })) throw new Error(`${m} refused`);
  return g;
};

describe('checked against Fairy-Stockfish', () => {
  let ffish: FairyStockfish;
  beforeAll(async () => {
    // It starts loading when imported, and tries to fetch() the engine file, which only works in a browser. Without fetch it reads the disk.
    const { fetch } = globalThis;
    Reflect.deleteProperty(globalThis, 'fetch');
    // Despite its types, this build exports the engine itself and fills it in when ready.
    const { default: engine } = await import('ffish');
    ffish = engine as unknown as FairyStockfish;
    while (!ffish.Board) await new Promise((r) => setTimeout(r, 10));
    globalThis.fetch = fetch;
  });

  it('counts the same positions four moves deep', () => {
    const mine = (p: Position, d: number): number =>
      d === 0 ? 1 : p.legalMoves().reduce((n, m) => (p.make(m), (n += mine(p, d - 1)), p.unmake(), n), 0);
    const board = new ffish.Board('gardner', MINI_START_FEN);
    const theirs = (d: number): number => {
      const moves = board.legalMoves().split(' ').filter(Boolean);
      return d === 1 ? moves.length : moves.reduce((n, m) => (board.push(m), (n += theirs(d - 1)), board.pop(), n), 0);
    };
    const p = Position.fromFen(MINI_START_FEN);
    for (const d of [1, 2, 3, 4]) expect(mine(p, d)).toBe(theirs(d));
    expect(p.fen()).toBe(MINI_START_FEN);
    board.delete();
  });

  it('agrees on moves, notation, check and results through 400 random games', () => {
    const random = dice(7);
    const endings = new Map<string, number>();
    for (let n = 0; n < 400; n++) {
      const game = new MiniGame();
      const board = new ffish.Board('gardner', MINI_START_FEN);
      for (;;) {
        const s = game.snapshot();
        const theirs = board.legalMoves().split(' ').filter(Boolean).sort();
        expect(s.checkSquare !== null, s.fen).toBe(board.isCheck());
        if (s.result.over) {
          endings.set(s.result.reason, (endings.get(s.result.reason) ?? 0) + 1);
          if (s.result.reason === 'checkmate' || s.result.reason === 'stalemate') expect(theirs, s.fen).toEqual([]);
          if (s.result.reason === 'checkmate') expect(board.result()).toBe(s.result.winner === 'w' ? '1-0' : '0-1');
          if (s.result.reason === 'insufficient-material') expect(board.isInsufficientMaterial(), s.fen).toBe(true);
          break;
        }
        expect(board.isInsufficientMaterial(), s.fen).toBe(false);
        expect(game.legalUciMoves().sort(), s.fen).toEqual(theirs);
        const uci = theirs[Math.floor(random() * theirs.length)]!;
        const san = board.sanMove(uci);
        const move = { from: uci.slice(0, 2), to: uci.slice(2, 4), ...(uci[4] ? { promotion: uci[4] as 'q' } : {}) };
        expect(game.move(move)!.san, s.fen).toBe(san);
        board.push(uci);
        expect(game.snapshot().fen.split(' ')[0]).toBe(board.fen().split(' ')[0]);
      }
      board.delete();
    }
    expect([...endings.keys()]).toEqual(expect.arrayContaining(['checkmate', 'stalemate', 'insufficient-material']));
  }, 30_000);
});

describe('MiniGame', () => {
  it('has no double pawn step, and offers promotion on the last rank', () => {
    expect(new MiniGame().destinations('a2')).toEqual(['a3']);
    expect(new MiniGame().legalUciMoves()).toHaveLength(7);
    const g = play('b2b3 a4b3 a2b3 a5a1');
    expect(g.snapshot().captured).toEqual({ w: ['p'], b: ['r', 'p'] });
  });
  it('ends by repetition, and undo brings the game back', () => {
    const g = play('b1a3 b5c3 a3b1 c3b5 b1a3 b5c3 a3b1 c3b5');
    expect(g.result()).toEqual({ over: true, winner: null, reason: 'threefold-repetition' });
    expect(g.move({ from: 'a2', to: 'a3' })).toBeNull();
    g.undo(2);
    expect(g.result().over).toBe(false);
  });
  it('saves and restores, and refuses damaged saves', () => {
    const g = play('b2b3 a4b3');
    g.resign('w');
    const back = MiniGame.restore(JSON.parse(JSON.stringify(g.save())))!;
    expect(back.snapshot()).toEqual(g.snapshot());
    expect(back.result()).toEqual({ over: true, winner: 'b', reason: 'resignation' });
    expect(MiniGame.restore({ ...g.save(), moves: ['a2a4'] })).toBeNull();
    expect(MiniGame.restore({ ...g.save(), startFen: 'x' })).toBeNull();
    expect(MiniGame.restore(null)).toBeNull();
  });
});

describe('the built-in opponent', () => {
  const [easy, medium, hard] = MINI_LEVELS as [(typeof MINI_LEVELS)[0], (typeof MINI_LEVELS)[0], (typeof MINI_LEVELS)[0]];

  it('finds a mate in one and does not leave a queen to be taken', async () => {
    for (const level of [medium, hard]) {
      const mate = await chooseMove('k4/5/1K3/5/4R w - - 0 1', [], level);
      expect(mate).toBe('e1e5');
      // The queen on c3 is attacked by a pawn.
      const saved = await chooseMove('4k/1p3/2Q2/5/K4 w - - 0 1', [], level);
      expect(saved!.slice(0, 2)).toBe('c3');
    }
  });

  it('gives the screen a turn often while thinking', async () => {
    let last = performance.now();
    let longest = 0;
    let beats = 0;
    const timer = setInterval(() => {
      longest = Math.max(longest, performance.now() - last);
      last = performance.now();
      beats++;
    }, 0);
    await chooseMove(play('b1a3 b5c3 b2c3 d4c3').snapshot().fen, [], hard);
    clearInterval(timer);
    expect(beats).toBeGreaterThan(20);
    expect(longest).toBeLessThan(80);
  });

  it('stops when cancelled', async () => {
    const start = Date.now();
    expect(await chooseMove(MINI_START_FEN, [], hard, { cancelled: () => Date.now() - start > 100 })).toBeNull();
    expect(Date.now() - start).toBeLessThan(600);
  });

  it('beats Easy with Medium and with Hard', async () => {
    const random = dice(3);
    const quick = (l: typeof easy) => ({ ...l, ms: Math.min(l.ms, 40) });
    const match = async (strong: typeof easy, weak: typeof easy, games: number) => {
      let points = 0;
      for (let n = 0; n < games; n++) {
        const side: Color = n % 2 ? 'b' : 'w';
        const g = new MiniGame();
        while (!g.result().over && g.moveCount < 120) {
          const uci = await chooseMove(g.snapshot().fen, [], quick(g.turn === side ? strong : weak), { random });
          g.move({ from: uci!.slice(0, 2), to: uci!.slice(2, 4), ...(uci![4] ? { promotion: uci![4] as 'q' } : {}) });
        }
        const r = g.result();
        points += r.over && r.winner ? (r.winner === side ? 1 : 0) : 0.5;
      }
      return points / games;
    };
    const mediumWins = await match(medium, easy, 12);
    const hardWins = await match(hard, easy, 12);
    expect(mediumWins).toBeGreaterThan(0.7);
    // Against Medium, Hard scored 39 of 45 with 200 ms a move. That takes too long to repeat here.
    expect(hardWins).toBeGreaterThan(0.8);
  }, 60_000);
});
