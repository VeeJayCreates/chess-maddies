import type { PieceType } from '@chess/core';

// Gardner's 5x5 chess: the usual pieces, but pawns move one square at a time, and there is no
// castling or en passant. Pawns promote on the last rank.
export const SIZE = 5;
export const MINI_START_FEN = 'rnbqk/ppppp/5/PPPPP/RNBQK w - - 0 1';

/** Positive for White, negative for Black. Squares run a1, b1 ... e5. */
export const [P, N, B, R, Q, K] = [1, 2, 3, 4, 5, 6] as const;
export const TYPES: PieceType[] = ['p', 'n', 'b', 'r', 'q', 'k'];
const LETTERS = 'pnbrqk';

/** from | to << 5 | promotion << 10 */
export type Move = number;
export const fromOf = (m: Move) => m & 31;
export const toOf = (m: Move) => (m >> 5) & 31;
export const promotionOf = (m: Move) => m >> 10;

const reach = (steps: [number, number][]) =>
  Array.from({ length: 25 }, (_, sq) =>
    steps
      .map(([f, r]) => [(sq % SIZE) + f, Math.floor(sq / SIZE) + r] as const)
      .filter(([f, r]) => f >= 0 && r >= 0 && f < SIZE && r < SIZE)
      .map(([f, r]) => r * SIZE + f),
  );
const DIAGONAL: [number, number][] = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const STRAIGHT: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const rays = (directions: [number, number][]) => {
  const all = directions.map(([f, r]) => reach([1, 2, 3, 4].map((n) => [f * n, r * n])));
  return Array.from({ length: 25 }, (_, sq) => all.map((d) => d[sq]!).filter((ray) => ray.length > 0));
};
const KNIGHT = reach([[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]);
const KING = reach([...DIAGONAL, ...STRAIGHT]);
const DIAGONAL_RAYS = rays(DIAGONAL);
const STRAIGHT_RAYS = rays(STRAIGHT);
/** Where a pawn of each colour captures. */
const PAWN_TAKES = { 1: reach([[1, 1], [-1, 1]]), [-1]: reach([[1, -1], [-1, -1]]) } as Record<number, number[][]>;

/** A board that moves can be made and unmade on. Used by both the rules and the opponent. */
export class Position {
  readonly board = new Int8Array(25);
  /** 1 when White is to move, -1 for Black. */
  turn: 1 | -1 = 1;
  halfmoves = 0;
  fullmove = 1;
  private kings = { 1: -1, [-1]: -1 } as Record<number, number>;
  private undoStack: { move: Move; captured: number; halfmoves: number }[] = [];

  static fromFen(fen: string): Position {
    const p = new Position();
    const [rows, turn, , , half, full] = fen.split(' ');
    rows!.split('/').forEach((row, i) => {
      let sq = (SIZE - 1 - i) * SIZE;
      for (const ch of row) {
        if (ch >= '1' && ch <= '5') sq += Number(ch);
        else {
          const type = LETTERS.indexOf(ch.toLowerCase()) + 1;
          p.board[sq] = ch === ch.toLowerCase() ? -type : type;
          if (type === K) p.kings[Math.sign(p.board[sq]!)] = sq;
          sq++;
        }
      }
    });
    p.turn = turn === 'b' ? -1 : 1;
    p.halfmoves = Number(half ?? 0);
    p.fullmove = Number(full ?? 1);
    return p;
  }

  /** Pieces and turn, which is all that matters for repetition in this game. */
  key(): string {
    let rows = '';
    for (let r = SIZE - 1; r >= 0; r--) {
      let empty = 0;
      for (let f = 0; f < SIZE; f++) {
        const piece = this.board[r * SIZE + f]!;
        if (piece === 0) empty++;
        else {
          if (empty) rows += empty;
          empty = 0;
          const letter = LETTERS[Math.abs(piece) - 1]!;
          rows += piece > 0 ? letter.toUpperCase() : letter;
        }
      }
      if (empty) rows += empty;
      if (r) rows += '/';
    }
    return `${rows} ${this.turn === 1 ? 'w' : 'b'}`;
  }

  fen(): string {
    return `${this.key()} - - ${this.halfmoves} ${this.fullmove}`;
  }

  kingSquare(side: number): number {
    return this.kings[side]!;
  }

  make(m: Move) {
    const [from, to, promotion] = [fromOf(m), toOf(m), promotionOf(m)];
    const piece = this.board[from]!;
    const captured = this.board[to]!;
    this.undoStack.push({ move: m, captured, halfmoves: this.halfmoves });
    this.board[from] = 0;
    this.board[to] = promotion ? promotion * this.turn : piece;
    if (piece === K * this.turn) this.kings[this.turn] = to;
    this.halfmoves = captured || piece === P * this.turn ? 0 : this.halfmoves + 1;
    if (this.turn === -1) this.fullmove++;
    this.turn = -this.turn as 1 | -1;
  }

  unmake() {
    const { move, captured, halfmoves } = this.undoStack.pop()!;
    this.turn = -this.turn as 1 | -1;
    if (this.turn === -1) this.fullmove--;
    this.halfmoves = halfmoves;
    const [from, to] = [fromOf(move), toOf(move)];
    const piece = promotionOf(move) ? P * this.turn : this.board[to]!;
    this.board[from] = piece;
    this.board[to] = captured;
    if (piece === K * this.turn) this.kings[this.turn] = from;
  }

  /** Is this square attacked by the given side? */
  attacked(sq: number, by: number): boolean {
    const { board } = this;
    // A pawn attacks this square from wherever an enemy pawn here would capture.
    for (const s of PAWN_TAKES[-by]![sq]!) if (board[s] === P * by) return true;
    for (const s of KNIGHT[sq]!) if (board[s] === N * by) return true;
    for (const s of KING[sq]!) if (board[s] === K * by) return true;
    return this.seen(DIAGONAL_RAYS[sq]!, B * by, Q * by) || this.seen(STRAIGHT_RAYS[sq]!, R * by, Q * by);
  }

  private seen(lines: number[][], a: number, b: number) {
    for (const ray of lines) {
      for (const s of ray) {
        const piece = this.board[s]!;
        if (piece === 0) continue;
        if (piece === a || piece === b) return true;
        break;
      }
    }
    return false;
  }

  inCheck(side: number = this.turn): boolean {
    return this.attacked(this.kings[side]!, -side);
  }

  /** Every move that doesn't leave the king attacked. */
  legalMoves(capturesOnly = false): Move[] {
    const side = this.turn;
    return this.candidates(capturesOnly).filter((m) => {
      this.make(m);
      const safe = !this.inCheck(side);
      this.unmake();
      return safe;
    });
  }

  private candidates(capturesOnly: boolean): Move[] {
    const { board, turn } = this;
    const out: Move[] = [];
    const lastRank = turn === 1 ? SIZE - 1 : 0;
    const pawn = (from: number, to: number) => {
      if (Math.floor(to / SIZE) !== lastRank) out.push(from | (to << 5));
      else for (const p of [Q, R, B, N]) out.push(from | (to << 5) | (p << 10));
    };
    const step = (from: number, targets: number[]) => {
      for (const to of targets) {
        const there = board[to]! * turn;
        if (there < 0 || (there === 0 && !capturesOnly)) out.push(from | (to << 5));
      }
    };
    const slide = (from: number, lines: number[][]) => {
      for (const ray of lines) {
        for (const to of ray) {
          const there = board[to]! * turn;
          if (there > 0) break;
          if (there < 0 || !capturesOnly) out.push(from | (to << 5));
          if (there < 0) break;
        }
      }
    };
    for (let from = 0; from < 25; from++) {
      switch (board[from]! * turn) {
        case P: {
          const ahead = from + SIZE * turn;
          if (board[ahead] === 0 && (!capturesOnly || Math.floor(ahead / SIZE) === lastRank)) pawn(from, ahead);
          for (const to of PAWN_TAKES[turn]![from]!) if (board[to]! * turn < 0) pawn(from, to);
          break;
        }
        case N: step(from, KNIGHT[from]!); break;
        case K: step(from, KING[from]!); break;
        case B: slide(from, DIAGONAL_RAYS[from]!); break;
        case R: slide(from, STRAIGHT_RAYS[from]!); break;
        case Q:
          slide(from, DIAGONAL_RAYS[from]!);
          slide(from, STRAIGHT_RAYS[from]!);
          break;
      }
    }
    return out;
  }

  /** Neither side could ever checkmate: bare kings, one minor piece, or bishops all on one colour. */
  insufficientMaterial(): boolean {
    let knights = 0;
    const bishops = [0, 0];
    for (let sq = 0; sq < 25; sq++) {
      const type = Math.abs(this.board[sq]!);
      if (type === 0 || type === K) continue;
      if (type === N) knights++;
      else if (type === B) bishops[sq % 2]!++;
      else return false;
    }
    if (knights) return knights === 1 && bishops[0]! + bishops[1]! === 0;
    return bishops[0] === 0 || bishops[1] === 0;
  }
}
