import type { Color, ComputerMode } from '@chess/core';
import { Stack } from 'expo-router';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { ComputerGame, Engine } from '../game/computer-game';
import { resultText } from '../game/result-text';
import { openReview } from '../learn/open-review';
import { usePoints, type Earned } from '../points/PointsProvider';
import { store } from '../storage/storage';
import type { BoardSize } from './board-geometry';
import { Button, ToolButton } from './Button';
import { ConfirmDialog, type Confirmation } from './ConfirmDialog';
import { Banner, GameTable } from './GameTable';
import { Text } from './Text';

interface Props<Level extends { id: number; name: string }> {
  game: ComputerGame<Level>;
  engine: Engine<Level>;
  level: Level;
  /** What the opponent is called. */
  opponent: string;
  storageKey: string;
  mode: ComputerMode;
  size?: BoardSize;
}

/** Playing the computer, whatever the kind of chess. */
export function ComputerPlay<Level extends { id: number; name: string }>(props: Props<Level>) {
  const { game, engine, level, opponent, storageKey, mode, size } = props;
  const state = useSyncExternalStore(game.subscribe, game.getState, game.getState);
  const { finishedComputerGame } = usePoints();
  const [earned, setEarned] = useState<Earned | null>(null);
  const [ask, setAsk] = useState<Confirmation | null>(null);
  const { snapshot, playerColor } = state;

  useEffect(() => game.attach(engine), [game, engine]);
  useEffect(() => {
    void store(storageKey, game.save());
  }, [game, snapshot, storageKey]);

  const over = snapshot.result.over;
  // A finished game that was reopened has already been counted.
  const counted = useRef(over);
  useEffect(() => {
    if (over && !counted.current && state.hinted) setEarned({ points: 0, hinted: true });
    else if (over && !counted.current) {
      const moves = snapshot.moves.map((m) => m.uci);
      setEarned(finishedComputerGame({ mode, level: level.id, you: playerColor, moves }, snapshot.result));
    } else if (!over) setEarned(null);
    counted.current = over;
  }, [over, snapshot, state.hinted, mode, level.id, playerColor, finishedComputerGame]);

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
        side={playerColor}
        player={playerColor}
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
        earned={earned}
        arrows={state.hint ? [state.hint] : undefined}
        again={<Button kind="primary" label="Play again" onPress={() => game.restart()} />}
        notice={
          state.engineError && (
            <Banner>
              <Text style={{ fontSize: 15, flexShrink: 1 }}>{state.engineError}</Text>
              <Button label="Try again" onPress={() => game.retryEngine()} />
            </Banner>
          )
        }
      >
        <ToolButton
          label={playerColor === 'w' ? 'Play Black' : 'Play White'}
          icon="flip"
          disabled={!state.canSwitch}
          accessibilityLabel={`Start a new game as ${playerColor === 'w' ? 'Black' : 'White'}`}
          onPress={() => game.switchColor()}
        />
        <ToolButton
          label={state.hinting ? 'Thinking…' : 'Hint'}
          icon="hint"
          on={state.hint !== null}
          disabled={!playersTurn || state.hinting}
          onPress={() => {
            if (state.hinted) void game.showHint();
            else {
              setAsk({
                title: 'Use hints?',
                message: "Take as many as you like, but this game won't earn points.",
                action: 'Show a hint',
                onConfirm: () => void game.showHint(),
              });
            }
          }}
        />
        {over && mode === 'standard' ? (
          <ToolButton label="Review" icon="review" on accessibilityLabel="Review this game" onPress={() => openReview(game.save().game, playerColor)} />
        ) : <ToolButton
          label="Restart"
          icon="restart"
          disabled={over || snapshot.moves.length === 0}
          onPress={() =>
            setAsk({
              title: 'Restart the game?',
              message: 'The current game will be lost.',
              action: 'Restart',
              onConfirm: () => game.restart(),
            })
          }
        />}
        <ToolButton
          danger
          label="Resign"
          icon="flag"
          disabled={over}
          onPress={() =>
            setAsk({
              title: 'Resign this game?',
              message: 'The computer will win.',
              action: 'Resign',
              onConfirm: () => game.resign(),
            })
          }
        />
      </GameTable>
      <ConfirmDialog ask={ask} onClose={() => setAsk(null)} />
    </>
  );
}
