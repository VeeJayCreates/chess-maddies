import {
  otherColor,
  type Color,
  type GameResult,
  type GameSnapshot,
  type MoveInput,
  type SavedGame,
} from '@chess/core';
import { SearchCancelled } from '../engine/uci-engine';

/** What a kind of chess must provide to be played against the computer. */
export interface Game {
  readonly initialFen: string;
  readonly turn: Color;
  readonly moveCount: number;
  readonly uciMoves: string[];
  legalUciMoves(): string[];
  destinations(from: string): string[];
  needsPromotion(from: string, to: string): boolean;
  move(move: MoveInput): unknown;
  resign(loser: Color): boolean;
  result(): GameResult;
  snapshot(): GameSnapshot;
  save(): SavedGame;
}

export interface Rules<Level extends { id: number }> {
  create(): Game;
  restore(saved: SavedGame): Game | null;
  level(id: number): Level;
  /** How hard to think when giving a hint. */
  hintLevel: Level;
}

export interface ComputerGameState {
  snapshot: GameSnapshot;
  playerColor: Color;
  levelId: number;
  thinking: boolean;
  engineError: string | null;
  /** Choosing the other colour starts again, so it's only offered when no game would be lost. */
  canSwitch: boolean;
  /** A suggested move, until the next move is made. */
  hint: { from: string; to: string } | null;
  hinting: boolean;
  /** A hint has been used at any point in this game. */
  hinted: boolean;
}

export interface SavedComputerGame {
  playerColor: Color;
  levelId: number;
  game: SavedGame;
  hinted?: boolean;
}

export interface Engine<Level> {
  bestMove(request: {
    startFen: string;
    moves: string[];
    legalMoves: string[];
    level: Level;
  }): Promise<string>;
  cancel(): void;
}

/** A game against the computer. Holds the rules and turn-taking, with no UI in it. */
export class ComputerGame<Level extends { id: number }> {
  private game: Game;
  private listeners = new Set<() => void>();
  private engine: Engine<Level> | null = null;
  private thinking = false;
  private engineError: string | null = null;
  private hint: ComputerGameState['hint'] = null;
  private hinting = false;
  private hinted = false;
  /** Bumped whenever a pending engine reply should no longer count. */
  private turnId = 0;
  private state: ComputerGameState;

  constructor(
    private readonly rules: Rules<Level>,
    private color: Color,
    readonly levelId: number,
    game: Game = rules.create(),
    private readonly minReplyMs = 450,
  ) {
    this.game = game;
    this.state = this.build();
  }

  get playerColor(): Color {
    return this.color;
  }

  static restore<L extends { id: number }>(rules: Rules<L>, saved: SavedComputerGame): ComputerGame<L> | null {
    const game = rules.restore(saved?.game);
    if (!game || (saved.playerColor !== 'w' && saved.playerColor !== 'b')) return null;
    const restored = new ComputerGame(rules, saved.playerColor, rules.level(saved.levelId).id, game);
    restored.hinted = saved.hinted === true;
    restored.state = restored.build();
    return restored;
  }

  save(): SavedComputerGame {
    return { playerColor: this.playerColor, levelId: this.levelId, game: this.game.save(), hinted: this.hinted };
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  getState = () => this.state;

  /** Connects (or replaces) the engine and lets it move if it is its turn. */
  attach(engine: Engine<Level>): () => void {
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
    this.stopEngine();
    this.emit();
    this.askEngine();
    return true;
  }

  /** Asks the engine what it would play for you. */
  async showHint(): Promise<void> {
    if (!this.engine || this.hinting || this.hint || !this.isPlayersTurn()) return;
    const id = ++this.turnId;
    this.hinting = true;
    this.engineError = null;
    this.emit();
    try {
      const uci = await this.engine.bestMove({
        startFen: this.game.initialFen,
        moves: this.game.uciMoves,
        legalMoves: this.game.legalUciMoves(),
        level: this.rules.hintLevel,
      });
      if (id !== this.turnId) return;
      this.hint = { from: uci.slice(0, 2), to: uci.slice(2, 4) };
      this.hinted = true;
    } catch (e) {
      if (id !== this.turnId || e instanceof SearchCancelled) return;
      console.warn('Hint failed:', e);
      this.engineError = 'The hint could not be worked out.';
    }
    this.hinting = false;
    this.emit();
  }

  /** Starts a new game with the other colour. */
  switchColor(): boolean {
    if (!this.canSwitch()) return false;
    this.color = otherColor(this.color);
    this.restart();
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
    this.game = this.rules.create();
    this.hinted = false;
    this.emit();
    this.askEngine();
  }

  retryEngine(): void {
    if (this.isPlayersTurn()) void this.showHint();
    else this.askEngine();
  }

  private isPlayersTurn() {
    return !this.game.result().over && this.game.turn === this.playerColor;
  }

  private canSwitch() {
    // As Black, the computer's first move doesn't count as having started.
    return this.game.result().over || this.game.moveCount <= (this.color === 'w' ? 0 : 1);
  }

  private stopEngine() {
    this.turnId++;
    this.thinking = false;
    this.engineError = null;
    this.hint = null;
    this.hinting = false;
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
          level: this.rules.level(this.levelId),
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
      canSwitch: this.canSwitch(),
      hint: this.hint,
      hinting: this.hinting,
      hinted: this.hinted,
    };
  }

  private emit() {
    this.state = this.build();
    for (const l of [...this.listeners]) l();
  }
}
