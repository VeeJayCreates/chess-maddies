import type { Color, EndReason, GameResult } from '@chess/core';

const REASONS: Record<EndReason, string> = {
  checkmate: 'by checkmate',
  resignation: 'by resignation',
  stalemate: 'by stalemate',
  'insufficient-material': 'not enough pieces left to checkmate',
  'threefold-repetition': 'the same position came up three times',
  'fifty-move-rule': '50 moves without a capture or pawn move',
  agreement: 'by agreement',
};

export function resultText(result: GameResult, player: Color): { title: string; detail: string } | null {
  if (!result.over) return null;
  const title = result.winner === null ? 'Draw' : result.winner === player ? 'You won' : 'You lost';
  return { title, detail: REASONS[result.reason] };
}
