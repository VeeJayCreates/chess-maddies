import { PracticeBoard, type GameSnapshot, type MoveInput, type PlayedMove } from '@chess/core';
import type { Goal, Step } from './lessons';

export interface LessonState {
  index: number;
  step: Step;
  position: Pick<GameSnapshot, 'pieces' | 'lastMove' | 'checkSquare'>;
  /** Stars still to collect. */
  stars: string[];
  status: 'todo' | 'wrong' | 'done';
  message: string;
  /** The last move made on this step, for its sound. */
  move: PlayedMove | null;
}

export const STUCK = "You can't get there from here, so I've put it back. Try another way.";

/** Works through a lesson's steps. Holds no UI. */
export class LessonPlay {
  private board!: PracticeBoard;
  private listeners = new Set<() => void>();
  private state!: LessonState;

  constructor(private readonly steps: readonly Step[]) {
    this.open(0);
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  getState = () => this.state;

  destinations = (from: string) => this.board.destinations(from);
  needsPromotion = (from: string, to: string) => this.board.needsPromotion(from, to);

  /** Goes on to the next step. Returns false at the end of the lesson. */
  next(): boolean {
    if (this.state.index + 1 >= this.steps.length) return false;
    this.open(this.state.index + 1);
    return true;
  }

  restart = () => this.open(this.state.index);

  move = (input: MoveInput): boolean => {
    const { step, stars, status } = this.state;
    if (step.kind === 'read' || status === 'done') return false;
    const before = this.board.fen;
    const move = this.board.move(input);
    if (!move) return false;

    if (step.kind === 'move') {
      if (!meets(step.goal, move)) {
        this.board = new PracticeBoard(before);
        this.set({ status: 'wrong', message: step.wrong, move: null });
        return false;
      }
      this.set({ position: this.board.position(), status: 'done', message: step.done, move });
      return true;
    }

    const left = stars.filter((s) => s !== move.to);
    this.board.pass();
    if (left.length > 0 && move.piece === 'p' && !canCollect(this.board.fen, left)) {
      this.open(this.state.index);
      this.set({ status: 'wrong', message: STUCK });
      return false;
    }
    const done = left.length === 0;
    this.set({ position: this.board.position(), stars: left, status: done ? 'done' : 'todo', message: done ? step.done : step.text, move });
    return true;
  };

  private open(index: number) {
    const step = this.steps[index]!;
    this.board = new PracticeBoard(step.fen);
    this.state = {
      index, step, position: this.board.position(), stars: step.kind === 'collect' ? step.stars : [],
      status: step.kind === 'read' ? 'done' : 'todo', message: step.text, move: null,
    };
    this.tell();
  }

  private set(change: Partial<LessonState>) {
    this.state = { ...this.state, ...change };
    this.tell();
  }

  private tell() {
    for (const l of [...this.listeners]) l();
  }
}

export function meets(goal: Goal | string[], move: PlayedMove): boolean {
  if (Array.isArray(goal)) return goal.includes(move.uci);
  switch (goal) {
    case 'any': return true;
    case 'check': return /[+#]$/.test(move.san);
    case 'checkmate': return move.san.endsWith('#');
    case 'castle': return move.san.startsWith('O-O');
    case 'promote': return move.promotion !== undefined;
    case 'en-passant': return move.enPassant === true;
  }
}

/** Whether every star can still be reached, moving freely. */
export function canCollect(fen: string, stars: string[]): boolean {
  const seen = new Set<string>();
  let open = [{ fen, stars }];
  while (open.length > 0) {
    const next: typeof open = [];
    for (const at of open) {
      for (const m of new PracticeBoard(at.fen).legalMoves()) {
        const left = at.stars.filter((s) => s !== m.to);
        if (left.length === 0) return true;
        const board = new PracticeBoard(at.fen);
        board.move(m);
        board.pass();
        const key = `${board.fen}|${left}`;
        if (seen.has(key)) continue;
        seen.add(key);
        next.push({ fen: board.fen, stars: left });
      }
    }
    open = next;
  }
  return false;
}
