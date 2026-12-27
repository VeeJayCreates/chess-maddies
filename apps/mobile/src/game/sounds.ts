import type { Color, GameSnapshot } from '@chess/core';

export type SoundName =
  | 'move' | 'opponent' | 'capture' | 'castle' | 'check' | 'checkmate' | 'promote' | 'illegal'
  | 'lift' | 'tap' | 'start' | 'win' | 'lose' | 'draw';

/** When things happen after checkmate, in milliseconds. The sound, the falling king and the vibration share it. */
export const MATE = { fallsMs: 420, landsMs: 900, resultMs: 1900 } as const;

type Position = Pick<GameSnapshot, 'moves' | 'result'>;

/** What a change of position should sound like. `player` is null when two people share the phone. */
export function moveSound(before: Position, after: Position, player: Color | null): SoundName | null {
  const added = after.moves.length - before.moves.length;
  if (added === 0) return null;
  if (after.moves.length === 0) return 'start';
  // The server refused a move, and the piece goes back.
  if (added < 0) return 'move';
  const { san, color } = after.moves.at(-1)!;
  const sound = sanSound(san);
  return sound === 'move' && player && color !== player ? 'opponent' : sound;
}

/** The sound of one move, from how it's written. */
export function sanSound(san: string): SoundName {
  if (san.endsWith('#')) return 'checkmate';
  if (san.endsWith('+')) return 'check';
  if (san.includes('=')) return 'promote';
  if (san.startsWith('O-O')) return 'castle';
  if (san.includes('x')) return 'capture';
  return 'move';
}

export function resultSound(before: Position, after: Position, player: Color | null): SoundName | null {
  if (before.result.over || !after.result.over) return null;
  const { winner } = after.result;
  if (!winner) return 'draw';
  return player && winner !== player ? 'lose' : 'win';
}
