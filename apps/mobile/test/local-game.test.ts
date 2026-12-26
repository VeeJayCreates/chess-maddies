import { parseUci } from '@chess/core';
import { describe, expect, it } from 'vitest';
import { LocalGame } from '../src/game/local-game';
import { resultText } from '../src/game/result-text';

const play = (g: LocalGame, moves: string) => moves.split(' ').map((m) => g.move(parseUci(m)!));
const snap = (g: LocalGame) => g.getState().snapshot;

describe('two players on one device', () => {
  it('alternates turns and refuses the wrong colour', () => {
    const g = new LocalGame();
    expect(g.destinations('e7')).toEqual([]);
    expect(play(g, 'e7e5')).toEqual([false]);
    expect(play(g, 'e2e4 d2d4 e7e5')).toEqual([true, false, true]);
    expect(snap(g).moves.map((m) => m.san)).toEqual(['e4', 'e5']);
    expect(snap(g).turn).toBe('w');
  });
  it('plays to checkmate and then stops', () => {
    const g = new LocalGame();
    play(g, 'f2f3 e7e5 g2g4 d8h4');
    expect(resultText(snap(g).result, null)).toEqual({ title: 'Black won', detail: 'by checkmate' });
    expect(play(g, 'a2a3')).toEqual([false]);
  });
  it('undoes one move at a time, including out of checkmate', () => {
    const g = new LocalGame();
    expect(g.undo()).toBe(false);
    play(g, 'f2f3 e7e5 g2g4 d8h4');
    g.undo();
    expect(snap(g)).toMatchObject({ turn: 'b', result: { over: false } });
    g.undo();
    expect(snap(g).turn).toBe('w');
    expect(snap(g).moves).toHaveLength(2);
  });
  it('supports resignation, an agreed draw and a restart', () => {
    const g = new LocalGame();
    play(g, 'e2e4');
    expect(g.resign('b')).toBe(true);
    expect(resultText(snap(g).result, null)).toEqual({ title: 'White won', detail: 'by resignation' });
    expect(g.agreeDraw()).toBe(false);
    g.restart();
    expect(snap(g)).toMatchObject({ moves: [], result: { over: false } });
    expect(g.agreeDraw()).toBe(true);
    expect(resultText(snap(g).result, null)).toEqual({ title: 'Draw', detail: 'by agreement' });
  });
  it('restores the position, turn and rotation choice', () => {
    const g = new LocalGame();
    g.setAutoRotate(true);
    play(g, 'e2e4 c7c5 g1f3');
    const back = LocalGame.restore(JSON.parse(JSON.stringify(g.save())))!;
    expect(back.getState()).toEqual(g.getState());
    expect(LocalGame.restore(null)).toBeNull();
    expect(LocalGame.restore({} as never)).toBeNull();
  });
  it('tells listeners only about real changes', () => {
    const g = new LocalGame();
    let calls = 0;
    const off = g.subscribe(() => calls++);
    play(g, 'e2e5 e2e4');
    expect(calls).toBe(1);
    off();
    g.undo();
    expect(calls).toBe(1);
  });
});
