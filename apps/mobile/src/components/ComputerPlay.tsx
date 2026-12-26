import { otherColor, type Color } from '@chess/core';
import { Stack } from 'expo-router';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Text } from 'react-native';
import type { ComputerGame, Engine } from '../game/computer-game';
import { resultText } from '../game/result-text';
import { store } from '../storage/storage';
import { ui } from '../theme/ui';
import type { BoardSize } from './board-geometry';
import { Button } from './Button';
import { ConfirmDialog, type Confirmation } from './ConfirmDialog';
import { Banner, ButtonRow, GameTable } from './GameTable';

interface Props<Level extends { id: number; name: string }> {
  game: ComputerGame<Level>;
  engine: Engine<Level>;
  level: Level;
  /** What the opponent is called. */
  opponent: string;
  storageKey: string;
  size?: BoardSize;
}

/** Playing the computer, whatever the kind of chess. */
export function ComputerPlay<Level extends { id: number; name: string }>(props: Props<Level>) {
  const { game, engine, level, opponent, storageKey, size } = props;
  const state = useSyncExternalStore(game.subscribe, game.getState, game.getState);
  const [flipped, setFlipped] = useState(false);
  const [ask, setAsk] = useState<Confirmation | null>(null);
  const { snapshot, playerColor } = state;

  useEffect(() => game.attach(engine), [game, engine]);
  useEffect(() => {
    void store(storageKey, game.save());
  }, [game, snapshot, storageKey]);

  const over = snapshot.result.over;
  const playersTurn = !over && snapshot.turn === playerColor;

  const status = (color: Color) => {
    if (color === playerColor) return playersTurn ? 'Your turn' : undefined;
    return state.thinking ? 'Thinking…' : undefined;
  };

  return (
    <>
      <Stack.Screen options={{ title: level.name }} />
      <GameTable
        snapshot={snapshot}
        side={flipped ? otherColor(playerColor) : playerColor}
        movable={playersTurn ? playerColor : null}
        game={{
          destinations: (from) => game.destinations(from),
          needsPromotion: (from, to) => game.needsPromotion(from, to),
          move: (move) => game.playerMove(move),
        }}
        name={(color) => (color === playerColor ? 'You' : `${opponent}, ${level.name}`)}
        status={status}
        {...(size ? { size } : {})}
        result={resultText(snapshot.result, playerColor)}
        notice={
          state.engineError && (
            <Banner>
              <Text style={{ color: ui.text, fontSize: 14, flexShrink: 1 }}>{state.engineError}</Text>
              <Button label="Try again" onPress={() => game.retryEngine()} />
            </Banner>
          )
        }
      >
        <ButtonRow>
          <Button grow label="Undo" disabled={!state.canUndo} onPress={() => game.undo()} />
          <Button grow label="Flip" onPress={() => setFlipped((f) => !f)} />
          {over ? (
            <Button grow kind="primary" label="Play again" onPress={() => game.restart()} />
          ) : (
            <>
              <Button
                grow
                label="Restart"
                disabled={snapshot.moves.length === 0}
                onPress={() =>
                  setAsk({
                    title: 'Restart the game?',
                    message: 'The current game will be lost.',
                    action: 'Restart',
                    onConfirm: () => game.restart(),
                  })
                }
              />
              <Button
                grow
                kind="danger"
                label="Resign"
                onPress={() =>
                  setAsk({
                    title: 'Resign this game?',
                    message: 'The computer will win.',
                    action: 'Resign',
                    onConfirm: () => game.resign(),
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
