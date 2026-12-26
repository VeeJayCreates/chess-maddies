import { otherColor } from '@chess/core';
import { router, Stack } from 'expo-router';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Board } from '../../components/Board';
import { Button } from '../../components/Button';
import { ConfirmDialog, type Confirmation } from '../../components/ConfirmDialog';
import { MoveList } from '../../components/MoveList';
import { PlayerBar } from '../../components/PlayerBar';
import { EngineProvider, useEngine } from '../../engine/EngineProvider';
import { levelById } from '../../engine/levels';
import { ComputerGame, type SavedComputerGame } from '../../game/computer-game';
import { resultText } from '../../game/result-text';
import { useSettings } from '../../storage/SettingsProvider';
import { KEYS, load, store } from '../../storage/storage';
import { radius, space, ui } from '../../theme/ui';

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
  const { boardTheme, pieceTheme } = useSettings();
  const { width, height } = useWindowDimensions();
  const [flipped, setFlipped] = useState(false);
  const [ask, setAsk] = useState<Confirmation | null>(null);
  const { snapshot, playerColor } = state;

  useEffect(() => game.attach(engine), [game, engine]);
  useEffect(() => {
    void store(KEYS.computerGame, game.save());
  }, [game, snapshot]);

  const side = flipped ? otherColor(playerColor) : playerColor;
  const result = resultText(snapshot.result, playerColor);
  const over = snapshot.result.over;
  const playersTurn = !over && snapshot.turn === playerColor;
  const boardWidth = Math.min(width - space.s * 2, Math.max(height - 380, 240), 640);

  const bar = (color: 'w' | 'b') => {
    const you = color === playerColor;
    const inCheck = snapshot.checkSquare !== null && snapshot.turn === color && !over;
    const status = inCheck
      ? 'Check'
      : !you && state.thinking
        ? 'Thinking…'
        : you && playersTurn
          ? 'Your turn'
          : undefined;
    return (
      <PlayerBar
        name={you ? 'You' : `Stockfish, ${levelById(state.levelId).name}`}
        color={color}
        snapshot={snapshot}
        pieceTheme={pieceTheme}
        {...(status ? { status } : {})}
      />
    );
  };

  return (
    <SafeAreaView style={styles.page} edges={['bottom', 'left', 'right']}>
      <Stack.Screen options={{ title: levelById(state.levelId).name }} />
      <View style={[styles.column, { width: boardWidth }]}>
        {bar(otherColor(side))}
        <Board
          width={boardWidth}
          snapshot={snapshot}
          side={side}
          movable={playersTurn ? playerColor : null}
          destinations={(from) => game.destinations(from)}
          needsPromotion={(from, to) => game.needsPromotion(from, to)}
          onMove={(move) => game.playerMove(move)}
          boardTheme={boardTheme}
          pieceTheme={pieceTheme}
        />
        {bar(side)}
        {result && (
          <View style={styles.banner} accessibilityLiveRegion="polite">
            <Text style={styles.bannerTitle}>{result.title}</Text>
            <Text style={styles.bannerDetail}>{result.detail}</Text>
          </View>
        )}
        {state.engineError && (
          <View style={styles.banner} accessibilityLiveRegion="polite">
            <Text style={styles.bannerDetail}>{state.engineError}</Text>
            <Button label="Try again" onPress={() => game.retryEngine()} />
          </View>
        )}
        <MoveList moves={snapshot.moves} />
        <View style={styles.row}>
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
        </View>
      </View>
      <ConfirmDialog ask={ask} onClose={() => setAsk(null)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: 'center' },
  column: { flex: 1, gap: space.s, paddingBottom: space.s },
  banner: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s, padding: space.m, borderRadius: radius.s, backgroundColor: ui.raised },
  bannerTitle: { color: ui.accent, fontSize: 17, fontWeight: '800' },
  bannerDetail: { color: ui.text, fontSize: 14, flexShrink: 1 },
  row: { flexDirection: 'row', gap: space.xs },
});
