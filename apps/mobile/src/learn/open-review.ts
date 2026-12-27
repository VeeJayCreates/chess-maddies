import type { Color, SavedGame } from '@chess/core';
import { router } from 'expo-router';
import { KEYS, store } from '../storage/storage';

export interface ReviewRequest {
  game: SavedGame;
  /** Whose mistakes to look for, or null for both players'. */
  you: Color | null;
}

export async function openReview(game: SavedGame, you: Color | null) {
  await store(KEYS.review, { game, you } satisfies ReviewRequest);
  router.push('/review');
}
