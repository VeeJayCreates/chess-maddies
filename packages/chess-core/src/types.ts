export type Color = 'w' | 'b';
export type PieceType = 'k' | 'q' | 'r' | 'b' | 'n' | 'p';
export type PromotionPiece = 'q' | 'r' | 'b' | 'n';

export interface Piece {
  color: Color;
  type: PieceType;
}

/** A move as the UI, the engine and the server exchange it. */
export interface MoveInput {
  from: string;
  to: string;
  promotion?: PromotionPiece;
}

export type EndReason =
  | 'checkmate'
  | 'resignation'
  | 'stalemate'
  | 'insufficient-material'
  | 'threefold-repetition'
  | 'fifty-move-rule'
  | 'agreement'
  | 'abandonment';

export type GameResult =
  | { over: false }
  | { over: true; winner: Color | null; reason: EndReason };

export interface PlayedMove extends MoveInput {
  san: string;
  uci: string;
  color: Color;
  piece: PieceType;
  captured?: PieceType;
  enPassant?: true;
}

/** Everything a screen needs to draw a position. Plain data, safe to serialise. */
export interface GameSnapshot {
  fen: string;
  turn: Color;
  pieces: Record<string, Piece>;
  moves: PlayedMove[];
  lastMove: { from: string; to: string } | null;
  /** Square of the king in check, if any. */
  checkSquare: string | null;
  /** Pieces captured BY each colour, most valuable first. */
  captured: Record<Color, PieceType[]>;
  /** White's material minus Black's, in pawns. */
  materialBalance: number;
  result: GameResult;
}

export interface SavedGame {
  version: 1;
  startFen: string;
  moves: string[];
  /** Only set for endings the position alone can't show. */
  declared: { winner: Color | null; reason: 'resignation' | 'agreement' | 'abandonment' } | null;
}

export const otherColor = (c: Color): Color => (c === 'w' ? 'b' : 'w');
