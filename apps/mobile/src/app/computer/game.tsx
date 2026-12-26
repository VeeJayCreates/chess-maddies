import { otherColor, type Color } from '@chess/core';
import { router, Stack } from 'expo-router';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Text } from 'react-native';
import { Button } from '../../components/Button';
import { ConfirmDialog, type Confirmation } from '../../components/ConfirmDialog';
import { Banner, ButtonRow, GameTable } from '../../components/GameTable';
import { EngineProvider, useEngine } from '../../engine/EngineProvider';
import { levelById } from '../../engine/levels';
import { ComputerGame, type SavedComputerGame } from '../../game/computer-game';
import { resultText } from '../../game/result-text';
import { KEYS, load, store } from '../../storage/storage';
import { ui } from '../../theme/ui';

export default function ComputerGameScreen() {
  const [game, setGame] = useState<ComputerGame | null>(null);

  useEffect(() => {
    load<SavedComputerGame>(KEYS.computerGame).then((saved) => {
      const restored = saved && ComputerGame.restore(saved);
      if (restored) setGame(restored);
      else router.replace('/computer');
    });
  }, []);

  if (!game) return null;
  return (
    <EngineProvider>
      <Play game={game} />
    </EngineProvider>
  );
}

function Play({ game }: { game: ComputerGame }) {
  const engine = useEngine();
  const state = useSyncExternalStore(game.subscribe, game.getState, game.getState);
  const [flipped, setFlipped] = useState(false);
  const [ask, setAsk] = useState<Confirmation | null>(null);
  const { snapshot, playerColor } = state;

  useEffect(() => game.attach(engine), [game, engine]);
  useEffect(() => {
    void store(KEYS.computerGame, game.save());
  }, [game, snapshot]);

  const over = snapshot.result.over;
  const playersTurn = !over && snapshot.turn === playerColor;

  const status = (color: Color) => {
    if (color === playerColor) return playersTurn ? 'Your turn' : undefined;
    return state.thinking ? 'Thinking…' : undefined;
  };

  return (
    <>
      <Stack.Screen options={{ title: levelById(state.levelId).name }} />
      <GameTable
        snapshot={snapshot}
        side={flipped ? otherColor(playerColor) : playerColor}
        movable={playersTurn ? playerColor : null}
        game={{
          destinations: (from) => game.destinations(from),
          needsPromotion: (from, to) => game.needsPromotion(from, to),
          move: (move) => game.playerMove(move),
        }}
        name={(color) => (color === playerColor ? 'You' : `Stockfish, ${levelById(state.levelId).name}`)}
        status={status}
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
