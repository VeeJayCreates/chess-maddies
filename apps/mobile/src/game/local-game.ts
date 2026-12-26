import { StandardGame, type Color, type GameSnapshot, type MoveInput, type SavedGame } from '@chess/core';

export interface LocalGameState {
  snapshot: GameSnapshot;
  autoRotate: boolean;
  canUndo: boolean;
}

export interface SavedLocalGame {
  autoRotate: boolean;
  game: SavedGame;
}

/** Two people sharing one device. Whoever's turn it is may move, resign or record a draw. */
export class LocalGame {
  private listeners = new Set<() => void>();
  private state: LocalGameState;

  constructor(
    private game: StandardGame = new StandardGame(),
    private autoRotate = false,
  ) {
    this.state = this.build();
  }

  static restore(saved: SavedLocalGame | null): LocalGame | null {
    const game = StandardGame.restore(saved?.game);
    return game && new LocalGame(game, saved?.autoRotate === true);
  }

  save(): SavedLocalGame {
    return { autoRotate: this.autoRotate, game: this.game.save() };
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  getState = () => this.state;

  destinations(from: string): string[] {
    return this.game.destinations(from);
  }

  needsPromotion(from: string, to: string): boolean {
    return this.game.needsPromotion(from, to);
  }

  move(move: MoveInput): boolean {
    return this.changed(this.game.move(move) !== null);
  }

  undo(): boolean {
    return this.changed(this.game.undo() > 0);
  }

  resign(loser: Color): boolean {
    return this.changed(this.game.resign(loser));
  }

  agreeDraw(): boolean {
    return this.changed(this.game.agreeDraw());
  }

  restart(): void {
    this.game = new StandardGame();
    this.changed(true);
  }

  setAutoRotate(on: boolean): void {
    this.autoRotate = on;
    this.changed(true);
  }

  private changed(did: boolean): boolean {
    if (did) {
      this.state = this.build();
      for (const l of [...this.listeners]) l();
    }
    return did;
  }

  private build(): LocalGameState {
    return {
      snapshot: this.game.snapshot(),
      autoRotate: this.autoRotate,
      canUndo: this.game.moveCount > 0,
    };
  }
}
