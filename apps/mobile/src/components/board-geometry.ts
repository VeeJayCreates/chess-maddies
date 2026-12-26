import type { Color } from '@chess/core';

export interface BoardSize {
  files: number;
  ranks: number;
}

/** Column and row from the top left of the screen for a square such as "e4". */
export function squareToCell(square: string, side: Color, { files, ranks }: BoardSize) {
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square.slice(1)) - 1;
  return side === 'w'
    ? { col: file, row: ranks - 1 - rank }
    : { col: files - 1 - file, row: rank };
}

export function cellToSquare(col: number, row: number, side: Color, { files, ranks }: BoardSize) {
  if (col < 0 || row < 0 || col >= files || row >= ranks) return null;
  const file = side === 'w' ? col : files - 1 - col;
  const rank = side === 'w' ? ranks - 1 - row : row;
  return String.fromCharCode(97 + file) + (rank + 1);
}
