import { parseUci, PracticeBoard } from '@chess/core';
import { describe, expect, it, vi } from 'vitest';
import { PuzzlePlay } from '../src/learn/puzzle-play';
import { PUZZLES, puzzlesIn, SETS } from '../src/learn/puzzles';

const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const mating = (board: PracticeBoard) => board.legalMoves().filter((m) => m.san.endsWith('#'));

describe('the puzzle collection', () => {
  it('is big enough, with no repeats', () => {
    for (const s of SETS) expect(puzzlesIn(s.id).length, s.id).toBeGreaterThanOrEqual(25);
    expect(new Set(PUZZLES.map((p) => p.id)).size).toBe(PUZZLES.length);
    expect(new Set(PUZZLES.map((p) => p.fen.split(' ')[0])).size).toBe(PUZZLES.length);
  });

  it('has legal answers that end on your move', () => {
    for (const p of PUZZLES) {
      const board = new PracticeBoard(p.fen);
      expect(p.line.length % 2, p.id).toBe(1);
      for (const uci of p.line) expect(board.move(parseUci(uci)!), `${p.id} ${uci}`).not.toBeNull();
    }
  });

  it('has exactly one mate in one', () => {
    for (const p of puzzlesIn('mate1')) expect(mating(new PracticeBoard(p.fen)).map((m) => m.uci), p.id).toEqual(p.line);
  });

  it('has exactly one way to mate in two, against every reply', () => {
    // Worked out by trying everything, without the engine that made them.
    const forces = (fen: string, uci: string) => {
      const board = new PracticeBoard(fen);
      board.move(parseUci(uci)!);
      const replies = board.legalMoves();
      return replies.length > 0 && replies.every((r) => {
        const next = new PracticeBoard(board.fen);
        next.move(r);
        return mating(next).length > 0;
      });
    };
    for (const p of puzzlesIn('mate2')) {
      expect(mating(new PracticeBoard(p.fen)), p.id).toEqual([]);
      const ways = new PracticeBoard(p.fen).legalMoves().filter((m) => forces(p.fen, m.uci)).map((m) => m.uci);
      expect(ways, p.id).toEqual([p.line[0]]);
    }
  }, 60_000);

  it('really wins material', () => {
    for (const p of puzzlesIn('win')) {
      const board = new PracticeBoard(p.fen);
      const you = board.turn;
      const count = () => Object.values(board.position().pieces).reduce((n, x) => n + (x.color === you ? 1 : -1) * VALUE[x.type], 0);
      const start = count();
      for (const uci of p.line) board.move(parseUci(uci)!);
      expect(count() - start, p.id).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('solving a puzzle', () => {
  const two = puzzlesIn('mate2')[0]!;
  const move = (p: PuzzlePlay, i: number) => p.move(parseUci(two.line[i]!)!);

  it('refuses a wrong move, plays the reply, and finishes', () => {
    vi.useFakeTimers();
    const p = new PuzzlePlay(two);
    const other = new PracticeBoard(two.fen).legalMoves().find((m) => m.uci !== two.line[0])!;
    const before = p.getState().position.pieces;
    expect(p.move(other)).toBe(false);
    expect(p.getState().status).toBe('wrong');
    expect(p.getState().position.pieces).toEqual(before);
    expect(move(p, 0)).toBe(true);
    expect(p.getState().status).toBe('replying');
    expect(move(p, 2)).toBe(false);
    vi.runAllTimers();
    expect(p.getState().status).toBe('right');
    expect(move(p, 2)).toBe(true);
    expect(p.getState().status).toBe('solved');
    vi.useRealTimers();
  });

  it('points at the piece first, then the move', () => {
    const p = new PuzzlePlay(two);
    const [from, to] = [two.line[0]!.slice(0, 2), two.line[0]!.slice(2, 4)];
    p.showHint();
    expect(p.getState()).toMatchObject({ hint: 1, hintSquare: from, arrow: null });
    p.showHint();
    expect(p.getState()).toMatchObject({ hint: 2, arrow: { from, to } });
  });
});
