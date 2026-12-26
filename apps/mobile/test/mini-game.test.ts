import type { MiniLevel } from '@chess/mini';
import { describe, expect, it } from 'vitest';
import { MiniEngine } from '../src/engine/mini-engine';
import { ComputerGame } from '../src/game/computer-game';
import { MINI_RULES } from '../src/game/rules';

const until = (game: ComputerGame<MiniLevel>, ready: () => boolean) =>
  new Promise<void>((resolve) => {
    const off = game.subscribe(() => ready() && (off(), resolve()));
    if (ready()) (off(), resolve());
  });

describe('Mini Chess in the app', () => {
  it('plays whole games against the built-in opponent, both sides', async () => {
    for (const color of ['w', 'b'] as const) {
      const game = new ComputerGame(MINI_RULES, color, 1, undefined, 0);
      game.attach(new MiniEngine());
      const state = () => game.getState();
      while (!state().snapshot.result.over && state().snapshot.moves.length < 200) {
        await until(game, () => !state().thinking && (state().snapshot.turn === color || state().snapshot.result.over));
        if (state().snapshot.result.over) break;
        const from = Object.keys(state().snapshot.pieces).find((s) => game.destinations(s).length > 0)!;
        const to = game.destinations(from)[0]!;
        const move = { from, to, ...(game.needsPromotion(from, to) ? { promotion: 'q' as const } : {}) };
        expect(game.playerMove(move)).toBe(true);
      }
      expect(state().engineError).toBeNull();
      expect(state().snapshot.moves.length).toBeGreaterThan(4);
      expect(ComputerGame.restore(MINI_RULES, JSON.parse(JSON.stringify(game.save())))!.getState().snapshot).toEqual(state().snapshot);
    }
  });

  it('drops the reply when a move is taken back while it thinks', async () => {
    const game = new ComputerGame(MINI_RULES, 'w', 3, undefined, 0);
    game.attach(new MiniEngine());
    game.playerMove({ from: 'b1', to: 'a3' });
    expect(game.getState().thinking).toBe(true);
    game.restart();
    await new Promise((r) => setTimeout(r, 100));
    expect(game.getState()).toMatchObject({ thinking: false, snapshot: { moves: [], turn: 'w' }, engineError: null });
  });
});
