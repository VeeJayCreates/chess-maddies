import type { Color, GameSnapshot, MoveInput, Piece } from '@chess/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Arrow } from '../learn/lessons';
import { trackPieces, type TrackedPiece } from '../game/track-pieces';
import { feedback } from '../sound/feedback';
import type { BoardTheme, PieceTheme } from '../theme/board-themes';
import type { BoardSize } from './board-geometry';

export interface BoardProps {
  /** Outer width in points. */
  width: number;
  snapshot: Pick<GameSnapshot, 'pieces' | 'lastMove' | 'checkSquare'>;
  side: Color;
  /** The colour that may move right now, or null to make the board read-only. */
  movable: Color | null;
  destinations(from: string): string[];
  needsPromotion(from: string, to: string): boolean;
  onMove(move: MoveInput): boolean;
  boardTheme: BoardTheme;
  pieceTheme: PieceTheme;
  size?: BoardSize;
  /** The square of a king that has just been checkmated. */
  mated?: { square: string; won: boolean } | null;
  /** Squares with a star to collect. */
  stars?: readonly string[] | undefined;
  arrows?: readonly Arrow[] | undefined;
}

/** Choosing and moving pieces, whichever way the board is drawn. */
export function useBoardPlay(props: BoardProps) {
  const { snapshot, movable } = props;
  const [selected, setSelected] = useState<string | null>(null);
  const [promoting, setPromoting] = useState<{ from: string; to: string } | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  /** A piece dropped by hand is already in place, so it shouldn't slide there again. */
  const dropped = useRef<string | null>(null);

  const nextId = useRef(1);
  const tracked = useRef<{ from: object | null; list: TrackedPiece[]; gone: TrackedPiece[] }>({ from: null, list: [], gone: [] });
  if (tracked.current.from !== snapshot.pieces) {
    const old = tracked.current.list;
    const list = trackPieces(old, snapshot.pieces, () => nextId.current++);
    const here = new Set(list.map((p) => p.id));
    tracked.current = { from: snapshot.pieces, list, gone: old.filter((p) => !here.has(p.id)) };
  }

  // A new position or a lost turn makes any half-made move meaningless.
  useEffect(() => {
    setSelected(null);
    setPromoting(null);
    setDragging(null);
    setHover(null);
  }, [snapshot.pieces, movable]);

  const targets = useMemo(
    () => new Set(selected ? props.destinations(selected) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selected, snapshot.pieces],
  );

  const own = (square: string | null) =>
    square !== null && movable !== null && snapshot.pieces[square]?.color === movable;

  const attempt = (from: string, to: string, byHand: boolean): boolean => {
    if (!props.destinations(from).includes(to)) {
      if (byHand) feedback('illegal');
      return false;
    }
    dropped.current = byHand ? to : null;
    if (props.needsPromotion(from, to)) {
      setPromoting({ from, to });
      return true;
    }
    return props.onMove({ from, to });
  };

  const tap = (square: string, wasSelected: string | null) => {
    if (wasSelected && wasSelected !== square && attempt(wasSelected, square, false)) return;
    const next = own(square) && square !== wasSelected ? square : null;
    if (next) feedback('lift');
    setSelected(next);
  };

  return {
    selected, setSelected, promoting, setPromoting, dragging, setDragging, hover, setHover,
    dropped, pieces: tracked.current.list, gone: tracked.current.gone, targets, own, attempt, tap,
  };
}

const NAMES = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' } as const;

export function squareLabel(square: string, piece: Piece | undefined, target: boolean, check: boolean, star = false) {
  const parts = [square];
  if (piece) parts.push(`${piece.color === 'w' ? 'white' : 'black'} ${NAMES[piece.type]}`);
  if (check) parts.push('in check');
  if (star) parts.push('star');
  if (target) parts.push(piece ? 'can capture' : 'can move here');
  return parts.join(', ');
}
