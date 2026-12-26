import { parseUci, StandardGame } from '@chess/core';
import { describe, expect, it } from 'vitest';
import { moveSound, resultSound } from '../src/game/sounds';

/** Plays the moves and returns the positions before and after the last one. */
function lastMove(moves: string) {
  const game = new StandardGame();
  let before = game.snapshot();
  for (const m of moves.split(' ')) {
    before = game.snapshot();
    expect(game.move(parseUci(m)!), m).toBeTruthy();
  }
  return { game, before, after: game.snapshot() };
}

describe('sounds', () => {
  it.each([
    ['your move', 'e2e4', 'w', 'move'],
    ["the opponent's move", 'e2e4', 'b', 'opponent'],
    ['either move on a shared phone', 'e2e4 e7e5', null, 'move'],
    ['a capture', 'e2e4 d7d5 e4d5', 'w', 'capture'],
    ['castling', 'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 e1g1', 'w', 'castle'],
    ['check', 'e2e4 f7f6 d1h5', 'b', 'check'],
    ['promotion', 'a2a4 b7b5 a4b5 a7a6 b5a6 c8b7 a6b7 h7h6 b7a8q', 'w', 'promote'],
  ] as const)('match %s', (_name, moves, player, sound) => {
    const { before, after } = lastMove(moves);
    expect(moveSound(before, after, player)).toBe(sound);
    expect(resultSound(before, after, player)).toBeNull();
  });

  it('match how the game ended for whoever is listening', () => {
    const { before, after } = lastMove('f2f3 e7e5 g2g4 d8h4');
    expect(moveSound(before, after, 'w')).toBe('checkmate');
    expect(resultSound(before, after, 'w')).toBe('lose');
    expect(resultSound(before, after, 'b')).toBe('win');
    expect(resultSound(before, after, null)).toBe('win');
    expect(resultSound(after, after, 'w')).toBeNull();
  });

  it('cover a refused move, restarting and nothing happening', () => {
    const { before, after } = lastMove('e2e4 e7e5');
    expect(moveSound(after, before, 'w')).toBe('move');
    expect(moveSound(after, new StandardGame().snapshot(), 'w')).toBe('start');
    expect(moveSound(after, after, 'w')).toBeNull();
  });
});
