export interface EngineLevel {
  id: number;
  name: string;
  blurb: string;
  /** Stockfish "Skill Level", 0-20. */
  skill: number;
  depth: number;
  /** Upper bound on thinking time, so slow phones stay responsive. */
  moveTimeMs: number;
  /**
   * Even Skill Level 0 beats most beginners, so easier levels also look at several candidate
   * moves and sometimes pick a worse one.
   */
  weaken?: {
    candidates: number;
    /** Higher means more willing to play worse moves, in centipawns. */
    spread: number;
    /** Chance of ignoring the engine and playing any legal move. */
    blunder: number;
  };
}

export const LEVELS: readonly EngineLevel[] = [
  { id: 1, name: 'Beginner', blurb: 'Just learning the moves', skill: 0, depth: 1, moveTimeMs: 300, weaken: { candidates: 10, spread: 200, blunder: 0.3 } },
  { id: 2, name: 'Novice', blurb: 'Often gives pieces away', skill: 0, depth: 2, moveTimeMs: 300, weaken: { candidates: 8, spread: 120, blunder: 0.14 } },
  { id: 3, name: 'Casual', blurb: 'Makes regular mistakes', skill: 0, depth: 3, moveTimeMs: 400, weaken: { candidates: 6, spread: 70, blunder: 0.05 } },
  { id: 4, name: 'Intermediate', blurb: 'Knows basic tactics', skill: 2, depth: 4, moveTimeMs: 500, weaken: { candidates: 4, spread: 35, blunder: 0 } },
  { id: 5, name: 'Club player', blurb: 'Punishes simple errors', skill: 5, depth: 6, moveTimeMs: 600 },
  { id: 6, name: 'Advanced', blurb: 'Solid all round', skill: 10, depth: 9, moveTimeMs: 900 },
  { id: 7, name: 'Expert', blurb: 'Very few mistakes', skill: 15, depth: 13, moveTimeMs: 1300 },
  { id: 8, name: 'Maximum', blurb: 'Full Stockfish strength', skill: 20, depth: 22, moveTimeMs: 2000 },
];

/** Full strength, but quick enough to wait for. */
export const HINT_LEVEL: EngineLevel = { id: 0, name: 'Hint', blurb: '', skill: 20, depth: 14, moveTimeMs: 1000 };

export const DEFAULT_LEVEL = 3;

export const levelById = (id: number): EngineLevel =>
  LEVELS.find((l) => l.id === id) ?? LEVELS[DEFAULT_LEVEL - 1]!;
