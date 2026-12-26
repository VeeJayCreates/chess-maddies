import type { Color, EndReason, GameResult } from '@chess/core';

const REASONS: Record<EndReason, string> = {
  checkmate: 'by checkmate',
  resignation: 'by resignation',
  stalemate: 'by stalemate',
  'insufficient-material': 'not enough pieces left to checkmate',
  'threefold-repetition': 'the same position came up three times',
  'fifty-move-rule': '50 moves without a capture or pawn move',
  agreement: 'by agreement',
  abandonment: 'a player left the game',
};

/** `player` is the person reading it, or null when both players share the screen. */
export function resultText(result: GameResult, player: Color | null): { title: string; detail: string } | null {
  if (!result.over) return null;
  const { winner, reason } = result;
  let title = 'Draw';
  if (winner && player) title = winner === player ? 'You won' : 'You lost';
  else if (winner) title = winner === 'w' ? 'White won' : 'Black won';
  return { title, detail: REASONS[reason] };
}
