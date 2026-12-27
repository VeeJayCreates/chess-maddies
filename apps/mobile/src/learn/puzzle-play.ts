import { parseUci, PracticeBoard, type Color, type GameSnapshot, type MoveInput, type PlayedMove } from '@chess/core';
import type { Arrow } from './lessons';
import type { Puzzle } from './puzzles';

export interface PuzzleState {
  position: Pick<GameSnapshot, 'pieces' | 'lastMove' | 'checkSquare'>;
  you: Color;
  /** `replying` is the short wait before the other side answers. */
  status: 'todo' | 'wrong' | 'right' | 'replying' | 'solved';
  /** 0 for none, 1 shows the piece, 2 shows the move. */
  hint: 0 | 1 | 2;
  /** The square of the piece to move, once a hint was asked for. */
  hintSquare: string | null;
  arrow: Arrow | null;
  move: PlayedMove | null;
}

/** One puzzle, from first look to solved. Holds no UI. */
export class PuzzlePlay {
  private board: PracticeBoard;
  /** How much of the answer has been played. */
  private at = 0;
  private listeners = new Set<() => void>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private state: PuzzleState;

  constructor(private readonly puzzle: Puzzle, private readonly replyMs = 600) {
    this.board = new PracticeBoard(puzzle.fen);
    this.state = {
      position: this.board.position(), you: this.board.turn, status: 'todo', hint: 0, hintSquare: null, arrow: null, move: null,
    };
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  getState = () => this.state;
  destinations = (from: string) => this.board.destinations(from);
  needsPromotion = (from: string, to: string) => this.board.needsPromotion(from, to);

  move = (input: MoveInput): boolean => {
    const { status } = this.state;
    if (status === 'solved' || status === 'replying') return false;
    const before = this.board.fen;
    const move = this.board.move(input);
    if (!move) return false;
    const mate = move.san.endsWith('#');
    // Another checkmate is just as good as the one written down.
    if (move.uci !== this.puzzle.line[this.at] && !mate) {
      const { lastMove } = this.state.position;
      this.board = new PracticeBoard(before);
      this.set({ status: 'wrong', position: { ...this.state.position, lastMove }, move: null });
      return false;
    }
    this.at++;
    const over = mate || this.at >= this.puzzle.line.length;
    this.set({ position: this.board.position(), status: over ? 'solved' : 'replying', hint: 0, hintSquare: null, arrow: null, move });
    if (!over) this.timer = setTimeout(this.reply, this.replyMs);
    return true;
  };

  /** First points at the piece, then shows the move. */
  showHint = () => {
    const { hint, status } = this.state;
    if (hint === 2 || status === 'solved' || status === 'replying') return;
    const { from, to } = parseUci(this.puzzle.line[this.at]!)!;
    this.set({ hint: hint === 0 ? 1 : 2, hintSquare: from, arrow: hint === 1 ? { from, to } : null });
  };

  /** Stops a reply that is still to come. */
  close = () => clearTimeout(this.timer);

  /** Carries on after close(), which React may call and then change its mind. */
  open = () => {
    if (this.state.status === 'replying') {
      clearTimeout(this.timer);
      this.timer = setTimeout(this.reply, this.replyMs);
    }
  };

  private reply = () => {
    const move = this.board.move(parseUci(this.puzzle.line[this.at]!)!)!;
    this.at++;
    this.set({ position: this.board.position(), status: 'right', move });
  };

  private set(change: Partial<PuzzleState>) {
    this.state = { ...this.state, ...change };
    for (const l of [...this.listeners]) l();
  }
}
