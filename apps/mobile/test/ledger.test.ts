import { DAILY_COMPUTER_POINTS, type GameResult } from '@chess/core';
import { describe, expect, it } from 'vitest';
import { addComputerGame, addOnlineGame, EMPTY, guestOnline, readLedger, waiting } from '../src/points/ledger';

const won: GameResult = { over: true, winner: 'w', reason: 'checkmate' };
const game = (n: number, endedAt = 1000) => ({ id: String(n), mode: 'standard' as const, level: 8, you: 'w' as const, moves: ['e2e4'], endedAt });

describe('points kept on the phone', () => {
  it('add up wins, ignore losses and stop at the daily limit', () => {
    let ledger = addComputerGame(EMPTY, { ...game(0), you: 'b' }, won).ledger;
    expect(ledger).toBe(EMPTY);
    const got = Array.from({ length: 8 }, (_, n) => {
      const added = addComputerGame(ledger, game(n), won);
      ledger = added.ledger;
      return [added.points, added.limited];
    });
    expect(got.slice(5)).toEqual([[80, false], [20, true], [0, true]]);
    expect(waiting(ledger)).toBe(DAILY_COMPUTER_POINTS);
    expect(addComputerGame(ledger, game(9, 1000 + 86_400_000), won)).toMatchObject({ points: 80, limited: false });
  });

  it('count an online game once', () => {
    const ledger = addOnlineGame(addOnlineGame(EMPTY, 'ABC-1', 50), 'ABC-1', 50);
    expect(guestOnline(ledger)).toBe(50);
    expect(addOnlineGame(ledger, 'ABC-2', 0)).toBe(ledger);
  });

  it('survive missing or damaged saved data', () => {
    expect(readLedger(null)).toEqual(EMPTY);
    expect(readLedger({ games: 5 } as never)).toEqual(EMPTY);
  });
});
