import { Chess, type Square } from 'chess.js';
import { toPlayed, toUci } from './standard-game';
import type { Color, GameSnapshot, MoveInput, Piece, PlayedMove } from './types';

/**
 * A position to practise on. Unlike a game it needs no kings, never ends in a draw, and can let
 * one side move several times running.
 */
export class PracticeBoard {
  private readonly chess: Chess;
  private last: GameSnapshot['lastMove'] = null;

  constructor(fen: string) {
    this.chess = new Chess(fen, { skipValidation: true });
  }

  get fen(): string {
    return this.chess.fen();
  }

  get turn(): Color {
    return this.chess.turn();
  }

  legalMoves(): PlayedMove[] {
    return this.chess.moves({ verbose: true }).map(toPlayed);
  }

  destinations(from: string): string[] {
    return [...new Set(this.chess.moves({ square: from as Square, verbose: true }).map((m) => m.to))];
  }

  needsPromotion(from: string, to: string): boolean {
    return this.chess.moves({ square: from as Square, verbose: true }).some((m) => m.to === to && m.promotion !== undefined);
  }

  /** Returns null and changes nothing if the move is illegal or needs a promotion piece. */
  move(input: MoveInput): PlayedMove | null {
    try {
      const done = toPlayed(this.chess.move({ ...input }));
      if (done.uci !== toUci(input)) {
        this.chess.undo();
        return null;
      }
      this.last = { from: done.from, to: done.to };
      return done;
    } catch {
      return null;
    }
  }

  /** Gives the turn straight back to whoever just moved. */
  pass(): void {
    const [pieces, turn, castling] = this.fen.split(' ');
    this.chess.load(`${pieces} ${turn === 'w' ? 'b' : 'w'} ${castling} - 0 1`, { skipValidation: true });
  }

  /** What a board needs to draw it. */
  position(): Pick<GameSnapshot, 'pieces' | 'lastMove' | 'checkSquare'> {
    const pieces: Record<string, Piece> = {};
    let checkSquare: string | null = null;
    const check = this.chess.isCheck();
    for (const cell of this.chess.board().flat()) {
      if (!cell) continue;
      pieces[cell.square] = { color: cell.color, type: cell.type };
      if (check && cell.type === 'k' && cell.color === this.turn) checkSquare = cell.square;
    }
    return { pieces, lastMove: this.last, checkSquare };
  }
}
