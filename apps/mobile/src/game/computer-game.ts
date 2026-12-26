import {
  otherColor,
  StandardGame,
  type Color,
  type GameSnapshot,
  type MoveInput,
  type SavedGame,
} from '@chess/core';
import { levelById } from '../engine/levels';
import { SearchCancelled, type UciEngine } from '../engine/uci-engine';

export interface ComputerGameState {
  snapshot: GameSnapshot;
  playerColor: Color;
  levelId: number;
  thinking: boolean;
  engineError: string | null;
  canUndo: boolean;
}

export interface SavedComputerGame {
  playerColor: Color;
  levelId: number;
  game: SavedGame;
}

type Engine = Pick<UciEngine, 'bestMove' | 'cancel'>;

/** A game against Stockfish. Holds the rules and turn-taking, with no UI in it. */
export class ComputerGame {
  private game: StandardGame;
  private listeners = new Set<() => void>();
  private engine: Engine | null = null;
  private thinking = false;
  private engineError: string | null = null;
  /** Bumped whenever a pending engine reply should no longer count. */
  private turnId = 0;
  private state: ComputerGameState;

  constructor(
    readonly playerColor: Color,
    readonly levelId: number,
    game: StandardGame = new StandardGame(),
    private readonly minReplyMs = 450,
  ) {
    this.game = game;
    this.state = this.build();
  }

  static restore(saved: SavedComputerGame): ComputerGame | null {
    const game = StandardGame.restore(saved?.game);
    if (!game || (saved.playerColor !== 'w' && saved.playerColor !== 'b')) return null;
    return new ComputerGame(saved.playerColor, levelById(saved.levelId).id, game);
  }

  save(): SavedComputerGame {
    return { playerColor: this.playerColor, levelId: this.levelId, game: this.game.save() };
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  getState = () => this.state;

  /** Connects (or replaces) the engine and lets it move if it is its turn. */
  attach(engine: Engine): () => void {
    this.engine = engine;
    this.askEngine();
    return () => {
      if (this.engine !== engine) return;
      this.stopEngine();
      this.engine = null;
    };
  }

  destinations(from: string): string[] {
    return this.isPlayersTurn() ? this.game.destinations(from) : [];
  }

  needsPromotion(from: string, to: string): boolean {
    return this.isPlayersTurn() && this.game.needsPromotion(from, to);
  }

  playerMove(move: MoveInput): boolean {
    if (!this.isPlayersTurn() || !this.game.move(move)) return false;
    this.emit();
    this.askEngine();
    return true;
  }

  /** Takes back to the player's previous turn, including the computer's reply. */
  undo(): boolean {
    const count = this.undoCount();
    if (count === 0) return false;
    this.stopEngine();
    this.game.undo(count);
    this.emit();
    return true;
  }

  resign(): boolean {
    if (!this.game.resign(this.playerColor)) return false;
    this.stopEngine();
    this.emit();
    return true;
  }

  restart(): void {
    this.stopEngine();
    this.game = new StandardGame();
    this.emit();
    this.askEngine();
  }

  retryEngine(): void {
    this.askEngine();
  }

  private isPlayersTurn() {
    return !this.game.result().over && this.game.turn === this.playerColor;
  }

  private undoCount(): number {
    const count = this.game.turn === this.playerColor ? 2 : 1;
    return this.game.moveCount >= count ? count : 0;
  }

  private stopEngine() {
    this.turnId++;
    this.thinking = false;
    this.engineError = null;
    this.engine?.cancel();
  }

  private async askEngine() {
    if (!this.engine || this.game.result().over) return;
    if (this.game.turn !== otherColor(this.playerColor)) return;
    const id = ++this.turnId;
    this.thinking = true;
    this.engineError = null;
    this.emit();
    try {
      const [uci] = await Promise.all([
        this.engine.bestMove({
          startFen: this.game.initialFen,
          moves: this.game.uciMoves,
          legalMoves: this.game.legalUciMoves(),
          level: levelById(this.levelId),
        }),
        new Promise((r) => setTimeout(r, this.minReplyMs)),
      ]);
      if (id !== this.turnId) return;
      const move: MoveInput = { from: uci.slice(0, 2), to: uci.slice(2, 4) };
      if (uci[4]) move.promotion = uci[4] as MoveInput['promotion'];
      if (!this.game.move(move)) throw new Error(`Engine move ${uci} was rejected`);
      this.thinking = false;
    } catch (e) {
      if (id !== this.turnId || e instanceof SearchCancelled) return;
      console.warn('Engine search failed:', e);
      this.thinking = false;
      this.engineError = 'The computer could not move.';
    }
    this.emit();
  }

  private build(): ComputerGameState {
    return {
      snapshot: this.game.snapshot(),
      playerColor: this.playerColor,
      levelId: this.levelId,
      thinking: this.thinking,
      engineError: this.engineError,
      canUndo: this.undoCount() > 0,
    };
  }

  private emit() {
    this.state = this.build();
    for (const l of [...this.listeners]) l();
  }
}
