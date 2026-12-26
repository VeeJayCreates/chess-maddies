import type { Piece } from '@chess/core';

export interface TrackedPiece extends Piece {
  id: number;
  square: string;
}

/**
 * Carries piece identities from one position to the next so the board can slide pieces
 * instead of redrawing them. Works from positions alone, so moves, castling, captures,
 * promotions and takebacks are all covered without special cases.
 */
export function trackPieces(
  previous: readonly TrackedPiece[],
  next: Record<string, Piece>,
  newId: () => number,
): TrackedPiece[] {
  const result: TrackedPiece[] = [];
  const unplaced = new Map(Object.entries(next));
  const moved: TrackedPiece[] = [];
  for (const p of previous) {
    const now = unplaced.get(p.square);
    if (now && now.color === p.color && now.type === p.type) {
      result.push(p);
      unplaced.delete(p.square);
    } else moved.push(p);
  }
  const claim = (match: (p: TrackedPiece) => boolean) => {
    const i = moved.findIndex(match);
    return i < 0 ? undefined : moved.splice(i, 1)[0];
  };
  const promoted: [string, Piece][] = [];
  for (const [square, piece] of unplaced) {
    const same = claim((p) => p.color === piece.color && p.type === piece.type);
    if (same) result.push({ ...same, square });
    else promoted.push([square, piece]);
  }
  for (const [square, piece] of promoted) {
    // A pawn that became a piece, or a piece that turned back into a pawn on undo.
    const pawn = claim((p) => p.color === piece.color && (p.type === 'p' || piece.type === 'p'));
    result.push({ ...piece, square, id: pawn?.id ?? newId() });
  }
  return result.sort((a, b) => a.id - b.id);
}
