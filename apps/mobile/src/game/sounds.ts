import type { Color, GameSnapshot } from '@chess/core';

export type SoundName =
  | 'move' | 'opponent' | 'capture' | 'castle' | 'check' | 'promote' | 'illegal'
  | 'lift' | 'tap' | 'start' | 'win' | 'lose' | 'draw';

type Position = Pick<GameSnapshot, 'moves' | 'result'>;

/** What a change of position should sound like. `player` is null when two people share the phone. */
export function moveSound(before: Position, after: Position, player: Color | null): SoundName | null {
  const added = after.moves.length - before.moves.length;
  if (added === 0) return null;
  if (after.moves.length === 0) return 'start';
  // Taking moves back is a piece going down on the board too.
  if (added < 0) return 'move';
  const { san, color } = after.moves.at(-1)!;
  if (/[+#]$/.test(san)) return 'check';
  if (san.includes('=')) return 'promote';
  if (san.startsWith('O-O')) return 'castle';
  if (san.includes('x')) return 'capture';
  return player && color !== player ? 'opponent' : 'move';
}

export function resultSound(before: Position, after: Position, player: Color | null): SoundName | null {
  if (before.result.over || !after.result.over) return null;
  const { winner } = after.result;
  if (!winner) return 'draw';
  return player && winner !== player ? 'lose' : 'win';
}
