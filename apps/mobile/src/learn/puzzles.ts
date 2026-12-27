import data from './puzzles.json';

export interface Puzzle {
  id: string;
  /** The side to move is the one solving it. */
  fen: string;
  /** Your move, the reply, your move, and so on. */
  line: string[];
}

export type SetId = 'mate1' | 'win' | 'mate2';

export const PUZZLES = data as Puzzle[];

export const SETS: readonly { id: SetId; title: string; blurb: string; task: string; piece: 'k' | 'q' | 'n' }[] = [
  { id: 'mate1', title: 'Checkmate in one', blurb: 'Find the move that ends the game', task: 'Find the one move that gives checkmate.', piece: 'k' },
  { id: 'win', title: 'Win material', blurb: 'Free pieces, forks and other tactics', task: 'Find the best move. It wins at least two points of material.', piece: 'n' },
  { id: 'mate2', title: 'Checkmate in two', blurb: 'Think one move further ahead', task: 'Checkmate in two moves, whatever the reply.', piece: 'q' },
];

export const puzzlesIn = (set: SetId) => PUZZLES.filter((p) => p.id.startsWith(`${set}-`));
