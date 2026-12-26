export const START_RATING = 1200;
const LOWEST = 100;

/** New players move quickly towards their real level, then settle. */
const stepSize = (gamesPlayed: number) => (gamesPlayed < 30 ? 40 : 20);

/** The new rating after one game. `score` is 1 for a win, 0.5 for a draw, 0 for a loss. */
export function newRating(mine: number, theirs: number, score: 0 | 0.5 | 1, gamesPlayed: number): number {
  const expected = 1 / (1 + 10 ** ((theirs - mine) / 400));
  return Math.max(LOWEST, mine + Math.round(stepSize(gamesPlayed) * (score - expected)));
}
