import { StandardGame, type Piece } from '@chess/core';
import { describe, expect, it, vi } from 'vitest';
import { cellToSquare, squareToCell } from '../src/components/board-geometry';
import { SearchCancelled } from '../src/engine/uci-engine';
import { ComputerGame } from '../src/game/computer-game';
import { STANDARD_RULES } from '../src/game/rules';
import { trackPieces, type TrackedPiece } from '../src/game/track-pieces';

const tick = () => new Promise((r) => setTimeout(r, 5));

/** An engine whose replies are released by hand. */
function fakeEngine() {
  let pending: { resolve(m: string): void; reject(e: Error): void } | null = null;
  return {
    asked: 0,
    bestMove() {
      this.asked++;
      return new Promise<string>((resolve, reject) => (pending = { resolve, reject }));
    },
    cancel() {
      pending?.reject(new SearchCancelled());
      pending = null;
    },
    async reply(m: string) {
      pending!.resolve(m);
      await tick();
    },
    async fail() {
      pending!.reject(new Error('boom'));
      await tick();
    },
  };
}
const start = (color: 'w' | 'b' = 'w') => {
  const engine = fakeEngine();
  const game = new ComputerGame(STANDARD_RULES, color, 3, undefined, 0);
  game.attach(engine);
  return { engine, game };
};

describe('game against the computer', () => {
  it('alternates turns and blocks the player while the computer thinks', async () => {
    const { engine, game } = start();
    expect(game.playerMove({ from: 'e2', to: 'e4' })).toBe(true);
    expect(game.getState().thinking).toBe(true);
    expect(game.playerMove({ from: 'd2', to: 'd4' })).toBe(false);
    expect(game.destinations('e7')).toEqual([]);
    await engine.reply('e7e5');
    expect(game.getState().thinking).toBe(false);
    expect(game.getState().snapshot.moves.map((m) => m.san)).toEqual(['e4', 'e5']);
  });
  it('moves first when the player is Black', () => {
    const { engine } = start('b');
    expect(engine.asked).toBe(1);
  });
  it('changes sides only when no game would be lost', async () => {
    const { engine, game } = start();
    expect(game.switchColor()).toBe(true);
    expect(game.getState()).toMatchObject({ playerColor: 'b', thinking: true });
    await engine.reply('e2e4');
    // The computer has moved but the player hasn't.
    expect(game.getState().canSwitch).toBe(true);
    game.playerMove({ from: 'e7', to: 'e5' });
    expect(game.getState().canSwitch).toBe(false);
    expect(game.switchColor()).toBe(false);
    game.resign();
    expect(game.switchColor()).toBe(true);
    expect(game.getState()).toMatchObject({ playerColor: 'w', snapshot: { moves: [], result: { over: false } } });
    expect(game.save().playerColor).toBe('w');
  });
  it('gives hints, forgets them after a move, and remembers they were used', async () => {
    const { engine, game } = start();
    const asking = game.showHint();
    expect(game.getState()).toMatchObject({ hinting: true, hinted: false });
    await engine.reply('d2d4');
    await asking;
    expect(game.getState()).toMatchObject({ hint: { from: 'd2', to: 'd4' }, hinting: false, hinted: true, thinking: false });
    game.playerMove({ from: 'e2', to: 'e4' });
    expect(game.getState()).toMatchObject({ hint: null, hinted: true, thinking: true });
    const back = ComputerGame.restore(STANDARD_RULES, JSON.parse(JSON.stringify(game.save())))!;
    expect(back.getState().hinted).toBe(true);
    game.restart();
    expect(game.getState().hinted).toBe(false);
  });
  it('drops a hint that arrives after you have moved', async () => {
    const { engine, game } = start();
    const asking = game.showHint();
    expect(game.playerMove({ from: 'e2', to: 'e4' })).toBe(true);
    await asking;
    expect(game.getState()).toMatchObject({ hint: null, hinting: false, hinted: false, thinking: true });
    await engine.reply('e7e5');
    expect(game.getState().snapshot.moves).toHaveLength(2);
  });
  it('ignores a late reply after a restart', async () => {
    const { engine, game } = start();
    game.playerMove({ from: 'e2', to: 'e4' });
    game.restart();
    await tick();
    expect(game.getState().snapshot.moves).toEqual([]);
    expect(engine.asked).toBe(1);
  });
  it('resigning ends the game while the computer is thinking', async () => {
    const { game } = start();
    game.playerMove({ from: 'e2', to: 'e4' });
    game.resign();
    await tick();
    expect(game.getState().snapshot.result).toEqual({ over: true, winner: 'b', reason: 'resignation' });
  });
  it('shows an engine failure and can retry', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { engine, game } = start();
    game.playerMove({ from: 'e2', to: 'e4' });
    await engine.fail();
    expect(game.getState().engineError).toBeTruthy();
    game.retryEngine();
    await engine.reply('e7e5');
    expect(game.getState()).toMatchObject({ engineError: null, thinking: false });
    warn.mockRestore();
  });
  it('continues a saved game, asking the computer if it was its turn', () => {
    const { game } = start();
    game.playerMove({ from: 'e2', to: 'e4' });
    const back = ComputerGame.restore(STANDARD_RULES, JSON.parse(JSON.stringify(game.save())))!;
    const engine = fakeEngine();
    back.attach(engine);
    expect(engine.asked).toBe(1);
    expect(back.getState().snapshot.moves).toHaveLength(1);
    expect(ComputerGame.restore(STANDARD_RULES, {} as never)).toBeNull();
  });
});

describe('piece tracking for animation', () => {
  const run = (fen: string, uci: string) => {
    let id = 1;
    const game = new StandardGame(fen);
    const start = game.snapshot().pieces;
    const before = trackPieces([], start, () => id++);
    game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] as 'q' | undefined });
    const after = trackPieces(before, game.snapshot().pieces, () => id++);
    // As when the server refuses a move and the piece goes back.
    const undone = trackPieces(after, start, () => id++);
    return { before, after, undone, game };
  };
  const at = (l: TrackedPiece[], s: string) => l.find((p) => p.square === s);
  it('keeps identities through castling', () => {
    const { before, after, undone } = run('4k3/8/8/8/8/8/8/4K2R w K - 0 1', 'e1g1');
    expect(at(after, 'g1')!.id).toBe(at(before, 'e1')!.id);
    expect(at(after, 'f1')!.id).toBe(at(before, 'h1')!.id);
    expect(undone).toEqual(before);
  });
  it('turns a pawn into a queen and back', () => {
    const { before, after, undone } = run('4k3/P7/8/8/8/8/8/4K3 w - - 0 1', 'a7a8q');
    expect(at(after, 'a8')).toMatchObject({ type: 'q', id: at(before, 'a7')!.id });
    expect(at(undone, 'a7')).toEqual(at(before, 'a7'));
  });
  it('removes a captured piece and always matches the position', () => {
    const { before, after, game } = run('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1', 'e4d5');
    expect(at(after, 'd5')!.id).toBe(at(before, 'e4')!.id);
    expect(after).toHaveLength(3);
    const shown: Record<string, Piece> = {};
    for (const p of after) shown[p.square] = { color: p.color, type: p.type };
    expect(shown).toEqual(game.snapshot().pieces);
  });
});

describe('board geometry', () => {
  it('round-trips every square from both sides, on 8x8 and 5x5', () => {
    for (const n of [8, 5]) for (const side of ['w', 'b'] as const) {
      const size = { files: n, ranks: n };
      for (let c = 0; c < n; c++) for (let r = 0; r < n; r++) {
        expect(squareToCell(cellToSquare(c, r, side, size)!, side, size)).toEqual({ col: c, row: r });
      }
    }
    expect(cellToSquare(0, 0, 'w', { files: 8, ranks: 8 })).toBe('a8');
    expect(cellToSquare(0, 0, 'b', { files: 8, ranks: 8 })).toBe('h1');
    expect(cellToSquare(8, 0, 'w', { files: 8, ranks: 8 })).toBeNull();
  });
});
