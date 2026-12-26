import { describe, expect, it } from 'vitest';
import { newRating } from '../src';

describe('Elo', () => {
  it('matches worked examples', () => {
    expect(newRating(1200, 1200, 1, 0)).toBe(1220);
    expect(newRating(1200, 1200, 0.5, 0)).toBe(1200);
    expect(newRating(1200, 1200, 0, 50)).toBe(1190);
    // A 400-point favourite is expected to score 10/11.
    expect(newRating(1600, 1200, 1, 50)).toBe(1602);
    expect(newRating(1200, 1600, 1, 50)).toBe(1218);
  });
  it('gives equals the same gain and loss, and never drops below the floor', () => {
    for (const [a, b] of [[1200, 1500], [1000, 1900], [1450, 1440]] as const) {
      expect(newRating(a, b, 1, 40) - a).toBe(b - newRating(b, a, 0, 40));
    }
    expect(newRating(105, 105, 0, 0)).toBe(100);
  });
});
