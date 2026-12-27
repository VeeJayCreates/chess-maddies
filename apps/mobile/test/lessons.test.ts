import { PracticeBoard } from '@chess/core';
import { describe, expect, it } from 'vitest';
import { canCollect, LessonPlay, meets, STUCK } from '../src/learn/lesson-play';
import { LESSONS } from '../src/learn/lessons';

describe('lessons', () => {
  const steps = LESSONS.flatMap((l) => l.steps.map((s, i) => [`${l.id} ${i + 1}`, s] as const));

  it.each(steps)('%s can be done', (_name, step) => {
    const board = new PracticeBoard(step.fen);
    // Longer text would not fit beside the board on a small phone.
    expect(step.text.length).toBeLessThanOrEqual(150);
    if (step.kind === 'collect') expect(canCollect(step.fen, step.stars)).toBe(true);
    if (step.kind !== 'move') return;
    expect(board.turn).toBe('w');
    const legal = board.legalMoves();
    expect(legal.some((m) => meets(step.goal, m))).toBe(true);
    if (Array.isArray(step.goal)) for (const uci of step.goal) expect(legal.map((m) => m.uci)).toContain(uci);
  });

  it('have different ids', () => {
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length);
  });
});

describe('working through a lesson', () => {
  const play = (id: string, step = 0) => {
    const p = new LessonPlay(LESSONS.find((l) => l.id === id)!.steps);
    for (let i = 0; i < step; i++) p.next();
    return p;
  };

  it('collects stars with one side moving again and again', () => {
    const p = play('rook');
    expect(p.move({ from: 'a1', to: 'b2' })).toBe(false);
    p.move({ from: 'a1', to: 'a7' });
    expect(p.getState()).toMatchObject({ stars: ['g7'], status: 'todo' });
    p.move({ from: 'a7', to: 'g7' });
    expect(p.getState()).toMatchObject({ stars: [], status: 'done' });
    expect(p.next()).toBe(true);
    expect(p.getState()).toMatchObject({ index: 1, status: 'todo' });
  });
  it('puts the piece back after a wrong answer', () => {
    const p = play('checkmate');
    expect(p.move({ from: 'a1', to: 'a7' })).toBe(false);
    expect(p.getState().status).toBe('wrong');
    expect(p.getState().position.pieces.a1).toBeDefined();
    expect(p.move({ from: 'a1', to: 'a8' })).toBe(true);
    expect(p.getState()).toMatchObject({ status: 'done', position: { checkSquare: 'g8' } });
  });
  it('starts again when a pawn has gone past its star', () => {
    const p = play('pawn', 1);
    expect(p.move({ from: 'e2', to: 'e3' })).toBe(false);
    expect(p.getState()).toMatchObject({ status: 'wrong', message: STUCK, stars: ['d3', 'e4'] });
    expect(p.getState().position.pieces.e2).toBeDefined();
  });
  it('knows en passant, castling and promotion', () => {
    const pawn = play('en-passant', 1);
    expect(pawn.move({ from: 'e5', to: 'e6' })).toBe(false);
    expect(pawn.move({ from: 'e5', to: 'd6' })).toBe(true);
    expect(pawn.getState().position.pieces.d5).toBeUndefined();
    expect(play('castling').move({ from: 'e1', to: 'g1' })).toBe(true);
    expect(play('promotion').move({ from: 'a7', to: 'a8', promotion: 'n' })).toBe(true);
  });
  it('ends after the last step', () => {
    const p = play('goal', 2);
    expect(p.next()).toBe(false);
  });
});
