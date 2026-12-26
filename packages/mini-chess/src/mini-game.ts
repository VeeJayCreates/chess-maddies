import {
  otherColor,
  type Color,
  type GameResult,
  type GameSnapshot,
  type MoveInput,
  type PieceType,
  type PlayedMove,
  type SavedGame,
} from '@chess/core';
import { fromOf, MINI_START_FEN, Position, promotionOf, SIZE, toOf, TYPES, type Move } from './position';

const VALUE: Record<PieceType, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const name = (sq: number) => String.fromCharCode(97 + (sq % SIZE)) + (Math.floor(sq / SIZE) + 1);
const typeOf = (piece: number) => TYPES[Math.abs(piece) - 1]!;

export const moveToUci = (m: Move) =>
  name(fromOf(m)) + name(toOf(m)) + (promotionOf(m) ? TYPES[promotionOf(m) - 1]! : '');

/** A game of Mini Chess. Same shape as StandardGame, so the same screens can show it. */
export class MiniGame {
  readonly initialFen = MINI_START_FEN;
  private position = Position.fromFen(MINI_START_FEN);
  private played: PlayedMove[] = [];
  private keys = [this.position.key()];
  private declared: SavedGame['declared'] = null;

  static restore(saved: SavedGame | null | undefined): MiniGame | null {
    if (saved?.version !== 1 || saved.startFen !== MINI_START_FEN || !Array.isArray(saved.moves)) return null;
    const game = new MiniGame();
    for (const uci of saved.moves) {
      if (typeof uci !== 'string' || !game.playUci(uci)) return null;
    }
    const d = saved.declared;
    if (d) {
      if (d.reason !== 'resignation' || (d.winner !== 'w' && d.winner !== 'b')) return null;
      if (!game.resign(otherColor(d.winner))) return null;
    }
    return game;
  }

  save(): SavedGame {
    return { version: 1, startFen: MINI_START_FEN, moves: this.uciMoves, declared: this.declared };
  }

  get turn(): Color {
    return this.position.turn === 1 ? 'w' : 'b';
  }
  /** Every position so far, for spotting repetitions. */
  get positions(): readonly string[] {
    return this.keys;
  }
  get moveCount() {
    return this.played.length;
  }
  get uciMoves() {
    return this.played.map((m) => m.uci);
  }

  legalUciMoves(): string[] {
    return this.result().over ? [] : this.position.legalMoves().map(moveToUci);
  }

  destinations(from: string): string[] {
    const targets = this.legalUciMoves().filter((m) => m.startsWith(from)).map((m) => m.slice(2, 4));
    return [...new Set(targets)];
  }

  needsPromotion(from: string, to: string): boolean {
    return this.legalUciMoves().includes(`${from}${to}q`);
  }

  move({ from, to, promotion }: MoveInput): PlayedMove | null {
    return this.playUci(from + to + (promotion ?? ''));
  }

  undo(count = 1): boolean {
    if (count < 1 || count > this.played.length) return false;
    this.declared = null;
    for (let i = 0; i < count; i++) {
      this.position.unmake();
      this.played.pop();
      this.keys.pop();
    }
    return true;
  }

  resign(loser: Color): boolean {
    if (this.result().over) return false;
    this.declared = { winner: otherColor(loser), reason: 'resignation' };
    return true;
  }

  result(): GameResult {
    const p = this.position;
    if (this.declared) return { over: true, ...this.declared };
    if (p.legalMoves().length === 0) {
      return p.inCheck()
        ? { over: true, winner: otherColor(this.turn), reason: 'checkmate' }
        : { over: true, winner: null, reason: 'stalemate' };
    }
    const draw = (reason: 'insufficient-material' | 'threefold-repetition' | 'fifty-move-rule') =>
      ({ over: true, winner: null, reason }) as const;
    if (p.insufficientMaterial()) return draw('insufficient-material');
    const now = this.keys.at(-1);
    if (this.keys.filter((k) => k === now).length >= 3) return draw('threefold-repetition');
    if (p.halfmoves >= 100) return draw('fifty-move-rule');
    return { over: false };
  }

  snapshot(): GameSnapshot {
    const pieces: GameSnapshot['pieces'] = {};
    let materialBalance = 0;
    this.position.board.forEach((piece, sq) => {
      if (piece === 0) return;
      const type = typeOf(piece);
      pieces[name(sq)] = { color: piece > 0 ? 'w' : 'b', type };
      materialBalance += Math.sign(piece) * VALUE[type];
    });
    const captured: Record<Color, PieceType[]> = { w: [], b: [] };
    for (const m of this.played) if (m.captured) captured[m.color].push(m.captured);
    for (const list of [captured.w, captured.b]) list.sort((a, b) => VALUE[b] - VALUE[a]);
    const last = this.played.at(-1);
    return {
      fen: this.position.fen(),
      turn: this.turn,
      pieces,
      moves: [...this.played],
      lastMove: last ? { from: last.from, to: last.to } : null,
      checkSquare: this.position.inCheck() ? name(this.position.kingSquare(this.position.turn)) : null,
      captured,
      materialBalance,
      result: this.result(),
    };
  }

  private playUci(uci: string): PlayedMove | null {
    if (this.result().over) return null;
    const p = this.position;
    const legal = p.legalMoves();
    const move = legal.find((m) => moveToUci(m) === uci);
    if (move === undefined) return null;
    const piece = typeOf(p.board[fromOf(move)]!);
    const taken = p.board[toOf(move)]!;
    const text = this.notation(move, legal);
    const color = this.turn;
    p.make(move);
    const check = p.inCheck() ? (p.legalMoves().length === 0 ? '#' : '+') : '';
    const played: PlayedMove = { from: uci.slice(0, 2), to: uci.slice(2, 4), san: text + check, uci, color, piece };
    if (uci[4]) played.promotion = uci[4] as NonNullable<MoveInput['promotion']>;
    if (taken) played.captured = typeOf(taken);
    this.played.push(played);
    this.keys.push(p.key());
    return played;
  }

  /** Standard algebraic notation, without the check mark. */
  private notation(move: Move, legal: Move[]): string {
    const { board } = this.position;
    const [from, to] = [fromOf(move), toOf(move)];
    const piece = board[from]!;
    const takes = board[to] ? 'x' : '';
    if (Math.abs(piece) === 1) {
      const promotion = promotionOf(move) ? `=${TYPES[promotionOf(move) - 1]!.toUpperCase()}` : '';
      return (takes ? name(from)[0] : '') + takes + name(to) + promotion;
    }
    // Say which piece moves if another of the same kind could go there too.
    const rivals = legal.map(fromOf).filter((f, i) => f !== from && board[f] === piece && toOf(legal[i]!) === to);
    let which = '';
    if (rivals.length > 0) {
      if (rivals.every((r) => r % SIZE !== from % SIZE)) which = name(from)[0]!;
      else if (rivals.every((r) => Math.floor(r / SIZE) !== Math.floor(from / SIZE))) which = name(from)[1]!;
      else which = name(from);
    }
    return typeOf(piece).toUpperCase() + which + takes + name(to);
  }
}
