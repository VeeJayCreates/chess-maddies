import { describe, expect, it } from 'vitest';
import { LiveGame, parseUci, StandardGame } from '../src';

describe('LiveGame', () => {
  it('agrees with StandardGame on every move and result, reloading after each move', () => {
    let seed = 11;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const endings = new Set<string>();
    for (let n = 0; n < 10; n++) {
      const full = new StandardGame();
      let live = new LiveGame();
      while (!full.result().over && full.moveCount < 120) {
        const legal = full.legalUciMoves();
        // Half the games shuffle pieces about, which is how repetitions happen.
        const quiet = n % 2 ? legal.filter((m) => /^[abgh][18]|[acfh][36]/.test(m)) : [];
        const pick = quiet.length ? quiet.slice(0, 2) : legal;
        const move = parseUci(pick[random(pick.length)]!)!;
        full.move(move);
        expect(live.move(move)).toBe(true);
        live = new LiveGame(JSON.parse(JSON.stringify(live.data)));
        expect(live.data.fen).toBe(full.fen);
        expect(live.result()).toEqual(full.result());
      }
      const r = full.result();
      if (r.over) endings.add(r.reason);
      expect(live.data.moves).toEqual(full.uciMoves);
    }
    expect(endings).toContain('threefold-repetition');
  }, 30_000);

  it('refuses illegal moves, missing or extra promotions, and moves after the end', () => {
    const g = new LiveGame();
    for (const uci of ['e2e5', 'e7e5', 'e2e4q']) expect(g.move(parseUci(uci)!), uci).toBe(false);
    const promote = new LiveGame({ fen: '7k/P7/8/8/8/8/8/K7 w - - 0 1', moves: [], seen: [], declared: null });
    expect(promote.move(parseUci('a7a8')!)).toBe(false);
    expect(promote.move(parseUci('a7a8n')!)).toBe(true);
    expect(g.resign('w')).toBe(true);
    expect(g.agreeDraw()).toBe(false);
    expect(g.move(parseUci('e2e4')!)).toBe(false);
    expect(g.result()).toEqual({ over: true, winner: 'b', reason: 'resignation' });
  });

  it('keeps moves in a long game cheap', () => {
    const g = new LiveGame();
    // Knights wander, never repeating three times, with a pawn move now and then.
    const full = new StandardGame();
    for (let i = 0, s = 5; i < 160; i++) {
      const legal = full.legalUciMoves();
      if (!legal.length) break;
      s = (s * 48271) % 2147483647;
      const move = parseUci(legal[s % legal.length]!)!;
      full.move(move);
      g.move(move);
    }
    const stored = JSON.stringify(g.data);
    const start = Date.now();
    for (let i = 0; i < 100; i++) new LiveGame(JSON.parse(stored)).result();
    const average = (Date.now() - start) / 100;
    expect(g.moveCount).toBeGreaterThan(50);
    expect(average).toBeLessThan(5);
  });
});
