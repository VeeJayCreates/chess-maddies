import { Chess } from 'chess.js';
import { STANDARD_START_FEN, toUci } from './standard-game';
import { otherColor, type Color, type GameResult, type MoveInput, type SavedGame } from './types';

export interface LiveGameData {
  fen: string;
  moves: string[];
  /** Positions since the last capture or pawn move, which are the only ones that can repeat. */
  seen: string[];
  declared: SavedGame['declared'];
}

/** Everything that matters for repetition: pieces, turn, castling rights and en passant. */
const keyOf = (fen: string) => fen.split(' ').slice(0, 4).join(' ');

/**
 * Standard chess for the server. It follows the same rules as StandardGame, but starts from the
 * current position instead of replaying every move, so a move late in a long game costs no more
 * than the first. It trusts its data, which only the server writes.
 */
export class LiveGame {
  private readonly chess: Chess;

  constructor(readonly data: LiveGameData = LiveGame.start()) {
    this.chess = new Chess(data.fen);
  }

  private static start(): LiveGameData {
    return { fen: STANDARD_START_FEN, moves: [], seen: [keyOf(STANDARD_START_FEN)], declared: null };
  }

  get turn(): Color {
    return this.chess.turn();
  }

  get moveCount(): number {
    return this.data.moves.length;
  }

  move(input: MoveInput): boolean {
    if (this.result().over) return false;
    const uci = toUci(input);
    try {
      if (this.chess.move({ ...input }).lan !== uci) {
        this.chess.undo();
        return false;
      }
    } catch {
      return false; // Illegal
    }
    const { data } = this;
    data.fen = this.chess.fen();
    data.moves.push(uci);
    if (data.fen.split(' ')[4] === '0') data.seen = [];
    data.seen.push(keyOf(data.fen));
    return true;
  }

  result(): GameResult {
    const { chess, data } = this;
    const draw = (reason: 'stalemate' | 'insufficient-material' | 'threefold-repetition' | 'fifty-move-rule') =>
      ({ over: true, winner: null, reason }) as const;
    if (data.declared) return { over: true, ...data.declared };
    if (chess.isCheckmate()) return { over: true, winner: otherColor(chess.turn()), reason: 'checkmate' };
    if (chess.isStalemate()) return draw('stalemate');
    if (chess.isInsufficientMaterial()) return draw('insufficient-material');
    const now = data.seen.at(-1);
    if (data.seen.filter((k) => k === now).length >= 3) return draw('threefold-repetition');
    if (chess.isDrawByFiftyMoves()) return draw('fifty-move-rule');
    return { over: false };
  }

  resign = (loser: Color) => this.declare({ winner: otherColor(loser), reason: 'resignation' });
  abandon = (loser: Color) => this.declare({ winner: otherColor(loser), reason: 'abandonment' });
  agreeDraw = () => this.declare({ winner: null, reason: 'agreement' });

  private declare(ending: NonNullable<SavedGame['declared']>): boolean {
    if (this.result().over) return false;
    this.data.declared = ending;
    return true;
  }
}
