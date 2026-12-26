import { chooseMove, MiniGame, type MiniLevel } from '@chess/mini';
import type { Engine } from '../game/computer-game';
import { SearchCancelled } from './uci-engine';

/** The Mini Chess opponent. It is part of the app, so there is nothing to load. */
export class MiniEngine implements Engine<MiniLevel> {
  private search = 0;

  async bestMove(request: Parameters<Engine<MiniLevel>['bestMove']>[0]): Promise<string> {
    const id = ++this.search;
    const { startFen, moves, level } = request;
    const game = MiniGame.restore({ version: 1, startFen, moves, declared: null });
    if (!game) throw new Error('Not a Mini Chess game');
    const move = await chooseMove(game.snapshot().fen, game.positions, level, { cancelled: () => id !== this.search });
    if (id !== this.search || !move) throw new SearchCancelled();
    return move;
  }

  cancel() {
    this.search++;
  }
}
