import type { Color } from '@chess/core';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Button } from '../components/Button';
import { ConfirmDialog, type Confirmation } from '../components/ConfirmDialog';
import { ButtonRow, GameTable } from '../components/GameTable';
import { LocalGame, type SavedLocalGame } from '../game/local-game';
import { resultText } from '../game/result-text';
import { KEYS, load, store } from '../storage/storage';

const NAME: Record<Color, string> = { w: 'White', b: 'Black' };
/** Long enough to see the move finish before the board turns round. */
const ROTATE_AFTER_MS = 650;

export default function LocalGameScreen() {
  const [game, setGame] = useState<LocalGame | null>(null);

  useEffect(() => {
    load<SavedLocalGame>(KEYS.localGame).then((saved) => {
      const old = LocalGame.restore(saved);
      const finished = old?.getState().snapshot.result.over;
      setGame(old && !finished ? old : new LocalGame(undefined, old?.getState().autoRotate));
    });
  }, []);

  return game && <Play game={game} />;
}

function Play({ game }: { game: LocalGame }) {
  const state = useSyncExternalStore(game.subscribe, game.getState, game.getState);
  const { snapshot, autoRotate } = state;
  const { turn } = snapshot;
  const over = snapshot.result.over;
  const [side, setSide] = useState<Color>(autoRotate ? turn : 'w');
  const [ask, setAsk] = useState<Confirmation | null>(null);

  useEffect(() => {
    void store(KEYS.localGame, game.save());
  }, [game, state]);

  useEffect(() => {
    if (!autoRotate || over || side === turn) return;
    const timer = setTimeout(() => setSide(turn), ROTATE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [autoRotate, over, side, turn]);

  // While the board is about to turn, a tap could land on the wrong square.
  const turning = autoRotate && side !== turn;

  return (
    <>
      <GameTable
        snapshot={snapshot}
        side={side}
        movable={over || turning ? null : turn}
        game={{
          destinations: (from) => game.destinations(from),
          needsPromotion: (from, to) => game.needsPromotion(from, to),
          move: (move) => game.move(move),
        }}
        name={(color) => NAME[color]}
        status={(color) => (!over && color === turn ? 'To move' : undefined)}
        result={resultText(snapshot.result, null)}
        rows={2}
      >
        <ButtonRow>
          <Button grow label="Undo" disabled={!state.canUndo} onPress={() => game.undo()} />
          <Button
            grow
            label="Flip"
            disabled={autoRotate && !over}
            onPress={() => setSide((s) => (s === 'w' ? 'b' : 'w'))}
          />
          <Button
            grow
            label={autoRotate ? 'Rotate: on' : 'Rotate: off'}
            accessibilityLabel={`Turn the board after each move, ${autoRotate ? 'on' : 'off'}`}
            onPress={() => game.setAutoRotate(!autoRotate)}
          />
        </ButtonRow>
        <ButtonRow>
          {over ? (
            <Button
              grow
              kind="primary"
              label="Play again"
              onPress={() => {
                game.restart();
                setSide('w');
              }}
            />
          ) : (
            <>
              <Button
                grow
                label="Draw"
                onPress={() =>
                  setAsk({
                    title: 'Agree to a draw?',
                    message: 'Both players need to agree. The game will end with no winner.',
                    action: 'Agree',
                    onConfirm: () => game.agreeDraw(),
                  })
                }
              />
              <Button
                grow
                label="Restart"
                disabled={snapshot.moves.length === 0}
                onPress={() =>
                  setAsk({
                    title: 'Restart the game?',
                    message: 'The current game will be lost.',
                    action: 'Restart',
                    onConfirm: () => {
                      game.restart();
                      setSide('w');
                    },
                  })
                }
              />
              <Button
                grow
                kind="danger"
                label="Resign"
                onPress={() =>
                  setAsk({
                    title: `${NAME[turn]} resigns?`,
                    message: `${NAME[turn === 'w' ? 'b' : 'w']} will win.`,
                    action: 'Resign',
                    onConfirm: () => game.resign(turn),
                  })
                }
              />
            </>
          )}
        </ButtonRow>
      </GameTable>
      <ConfirmDialog ask={ask} onClose={() => setAsk(null)} />
    </>
  );
}
