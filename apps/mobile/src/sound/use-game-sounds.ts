import type { Color, GameSnapshot } from '@chess/core';
import { useEffect, useRef } from 'react';
import { MATE, moveSound, resultSound } from '../game/sounds';
import { feedback } from './feedback';

/** Lets the last move be heard before the result. */
const RESULT_AFTER_MS = 420;

export function useGameSounds(snapshot: GameSnapshot, player: Color | null) {
  const before = useRef<GameSnapshot | null>(null);
  useEffect(() => {
    const old = before.current;
    before.current = snapshot;
    if (!old) {
      if (snapshot.moves.length === 0) feedback('start');
      return;
    }
    const move = moveSound(old, snapshot, player);
    if (move) feedback(move);
    const result = resultSound(old, snapshot, player);
    if (!result) return;
    const timer = setTimeout(() => feedback(result), move === 'checkmate' ? MATE.resultMs : RESULT_AFTER_MS);
    return () => clearTimeout(timer);
  }, [snapshot, player]);
}
