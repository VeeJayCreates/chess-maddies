import { Chess, type Move, type Square } from 'chess.js';
import {
  otherColor,
  type Color,
  type GameResult,
  type GameSnapshot,
  type MoveInput,
  type Piece,
  type PieceType,
  type PlayedMove,
  type PromotionPiece,
  type SavedGame,
} from './types';

export const STANDARD_START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const VALUE: Record<PieceType, number> = { q: 9, r: 5, b: 3, n: 3, p: 1, k: 0 };
const UCI = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/;

export function parseUci(uci: string): MoveInput | null {
  const m = UCI.exec(uci);
  if (!m) return null;
  const move: MoveInput = { from: m[1]!, to: m[2]! };
  if (m[3]) move.promotion = m[3] as PromotionPiece;
  return move;
}

export const toUci = (m: MoveInput): string => m.from + m.to + (m.promotion ?? '');

/**
 * Standard chess game state. chess.js decides what is legal; this class adds what an app
 * needs on top: resignations, agreed draws, takebacks, snapshots and save/restore.
 * It has no UI or platform dependencies, so the server can use the same code.
 *
 * Threefold repetition and the fifty-move rule end the game automatically.
 */
export class StandardGame {
  private readonly chess: Chess;
  private readonly startFen: string;
  private readonly played: PlayedMove[] = [];
  private declared: SavedGame['declared'] = null;

  constructor(startFen: string = STANDARD_START_FEN) {
    this.chess = new Chess(startFen);
    this.startFen = startFen;
  }

  /** Rebuilds a saved game, or returns null if the data is damaged or contains an illegal move. */
  static restore(data: unknown): StandardGame | null {
    try {
      const saved = data as SavedGame;
      if (saved?.version !== 1 || !Array.isArray(saved.moves)) return null;
      const game = new StandardGame(saved.startFen);
      for (const uci of saved.moves) {
        const move = parseUci(uci);
        // Playing on after mate or stalemate needs no check here: there is no legal move to play.
        if (!move || game.isDrawnByRule() || !game.apply(move)) return null;
      }
      const d = saved.declared;
      if (d) {
        if (d.reason === 'agreement' && d.winner === null) game.agreeDraw();
        else if (d.reason !== 'agreement' && (d.winner === 'w' || d.winner === 'b')) {
          const loser = otherColor(d.winner);
          if (d.reason === 'resignation') game.resign(loser);
          else if (d.reason === 'abandonment') game.abandon(loser);
          else return null;
        } else return null;
      }
      return game;
    } catch {
      return null;
    }
  }

  save(): SavedGame {
    return {
      version: 1,
      startFen: this.startFen,
      moves: this.played.map((m) => m.uci),
      declared: this.declared,
    };
  }

  get turn(): Color {
    return this.chess.turn();
  }

  get fen(): string {
    return this.chess.fen();
  }

  get moveCount(): number {
    return this.played.length;
  }

  get uciMoves(): string[] {
    return this.played.map((m) => m.uci);
  }

  get initialFen(): string {
    return this.startFen;
  }

  /** Legal destination squares for the piece on `from`. Empty once the game is over. */
  destinations(from: string): string[] {
    if (this.result().over) return [];
    const moves = this.chess.moves({ square: from as Square, verbose: true });
    return [...new Set(moves.map((m) => m.to))];
  }

  legalUciMoves(): string[] {
    if (this.result().over) return [];
    return this.chess.moves({ verbose: true }).map((m) => m.lan);
  }

  needsPromotion(from: string, to: string): boolean {
    if (this.result().over) return false;
    return this.chess
      .moves({ square: from as Square, verbose: true })
      .some((m) => m.to === to && m.promotion !== undefined);
  }

  /**
   * Plays a move. Returns null and changes nothing if it is illegal, if the game is over,
   * or if a pawn reaches the last rank with no promotion piece chosen.
   */
  move(input: MoveInput): PlayedMove | null {
    return this.result().over ? null : this.apply(input);
  }

  private apply(input: MoveInput): PlayedMove | null {
    let done: PlayedMove;
    try {
      done = toPlayed(this.chess.move({ ...input }));
    } catch {
      return null; // chess.js throws on illegal moves and leaves the position alone
    }
    // chess.js ignores a promotion piece on a move that isn't a promotion; we don't.
    if (done.uci !== toUci(input)) {
      this.chess.undo();
      return null;
    }
    this.played.push(done);
    return done;
  }

  /** Takes back up to `count` half-moves. Also cancels a resignation or agreed draw. */
  undo(count = 1): number {
    let undone = 0;
    while (undone < count && this.chess.undo()) {
      this.played.pop();
      undone++;
    }
    if (undone > 0) this.declared = null;
    return undone;
  }

  resign(loser: Color): boolean {
    if (this.result().over) return false;
    this.declared = { winner: otherColor(loser), reason: 'resignation' };
    return true;
  }

  /** Ends the game against a player who left and didn't come back. */
  abandon(loser: Color): boolean {
    if (this.result().over) return false;
    this.declared = { winner: otherColor(loser), reason: 'abandonment' };
    return true;
  }

  agreeDraw(): boolean {
    if (this.result().over) return false;
    this.declared = { winner: null, reason: 'agreement' };
    return true;
  }

  private isDrawnByRule(): boolean {
    const c = this.chess;
    return c.isInsufficientMaterial() || c.isThreefoldRepetition() || c.isDrawByFiftyMoves();
  }

  result(): GameResult {
    if (this.declared) return { over: true, ...this.declared };
    const c = this.chess;
    if (c.isCheckmate()) return { over: true, winner: otherColor(c.turn()), reason: 'checkmate' };
    if (c.isStalemate()) return { over: true, winner: null, reason: 'stalemate' };
    if (c.isInsufficientMaterial()) {
      return { over: true, winner: null, reason: 'insufficient-material' };
    }
    if (c.isThreefoldRepetition()) {
      return { over: true, winner: null, reason: 'threefold-repetition' };
    }
    if (c.isDrawByFiftyMoves()) return { over: true, winner: null, reason: 'fifty-move-rule' };
    return { over: false };
  }

  snapshot(): GameSnapshot {
    const pieces: Record<string, Piece> = {};
    let materialBalance = 0;
    let checkSquare: string | null = null;
    const inCheck = this.chess.isCheck();
    for (const row of this.chess.board()) {
      for (const cell of row) {
        if (!cell) continue;
        pieces[cell.square] = { color: cell.color, type: cell.type };
        materialBalance += cell.color === 'w' ? VALUE[cell.type] : -VALUE[cell.type];
        if (inCheck && cell.type === 'k' && cell.color === this.chess.turn()) {
          checkSquare = cell.square;
        }
      }
    }
    const captured: Record<Color, PieceType[]> = { w: [], b: [] };
    for (const m of this.played) if (m.captured) captured[m.color].push(m.captured);
    captured.w.sort((a, b) => VALUE[b] - VALUE[a]);
    captured.b.sort((a, b) => VALUE[b] - VALUE[a]);
    const last = this.played.at(-1);
    return {
      fen: this.chess.fen(),
      turn: this.chess.turn(),
      pieces,
      moves: [...this.played],
      lastMove: last ? { from: last.from, to: last.to } : null,
      checkSquare,
      captured,
      materialBalance,
      result: this.result(),
    };
  }
}

function toPlayed(m: Move): PlayedMove {
  const out: PlayedMove = {
    from: m.from,
    to: m.to,
    san: m.san,
    uci: m.lan,
    color: m.color,
    piece: m.piece,
  };
  if (m.promotion) out.promotion = m.promotion as PromotionPiece;
  if (m.captured) out.captured = m.captured;
  return out;
}
