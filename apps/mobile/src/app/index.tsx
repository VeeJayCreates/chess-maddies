import { StandardGame } from '@chess/core';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAccount } from '../account/AccountProvider';
import { Board } from '../components/Board';
import { Button } from '../components/Button';
import { levelById, type EngineLevel } from '../engine/levels';
import { ComputerGame, type SavedComputerGame } from '../game/computer-game';
import { LocalGame, type SavedLocalGame } from '../game/local-game';
import { MINI_RULES, STANDARD_RULES } from '../game/rules';
import { useSettings } from '../storage/SettingsProvider';
import { KEYS, load } from '../storage/storage';
import { space, ui } from '../theme/ui';

export default function Home() {
  const { boardTheme, pieceTheme } = useSettings();
  const { me } = useAccount();
  const { width, height } = useWindowDimensions();
  const [saved, setSaved] = useState<ComputerGame<EngineLevel> | null>(null);
  const [miniWaiting, setMiniWaiting] = useState(false);
  const [localWaiting, setLocalWaiting] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let current = true;
      load<SavedComputerGame>(KEYS.computerGame).then((s) => {
        const game = s && ComputerGame.restore(STANDARD_RULES, s);
        const state = game?.getState().snapshot;
        if (current) setSaved(game && state && !state.result.over && state.moves.length > 0 ? game : null);
      });
      load<SavedComputerGame>(KEYS.miniGame).then((s) => {
        const state = s && ComputerGame.restore(MINI_RULES, s)?.getState().snapshot;
        if (current) setMiniWaiting(!!state && !state.result.over && state.moves.length > 0);
      });
      load<SavedLocalGame>(KEYS.localGame).then((s) => {
        const state = LocalGame.restore(s)?.getState().snapshot;
        if (current) setLocalWaiting(!!state && !state.result.over && state.moves.length > 0);
      });
      return () => {
        current = false;
      };
    }, []),
  );

  // The board on the home screen is the unfinished game, if there is one.
  const opening = useMemo(() => new StandardGame().snapshot(), []);
  const boardWidth = Math.min(width - space.l * 2, height * 0.45, 440);

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={styles.page}>
        <Text style={styles.title} accessibilityRole="header">Chess</Text>
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden pointerEvents="none">
          <Board
            width={boardWidth}
            snapshot={saved?.getState().snapshot ?? opening}
            side={saved?.playerColor ?? 'w'}
            movable={null}
            destinations={() => []}
            needsPromotion={() => false}
            onMove={() => false}
            boardTheme={boardTheme}
            pieceTheme={pieceTheme}
          />
        </View>
        <View style={styles.actions}>
          {saved && (
            <Button
              kind="primary"
              label={`Continue against ${levelById(saved.levelId).name}`}
              onPress={() => router.push('/computer/game')}
            />
          )}
          <Button
            kind={saved ? 'plain' : 'primary'}
            label={saved ? 'New game against the computer' : 'Play the computer'}
            onPress={() => router.push('/computer')}
          />
          <Button label="Play online with a friend" onPress={() => router.push('/online')} />
          <Button
            label={localWaiting ? 'Continue two-player game' : 'Two players on this device'}
            onPress={() => router.push('/local')}
          />
          <Button
            label={miniWaiting ? 'Continue Mini Chess' : 'Mini Chess, on a small board'}
            onPress={() => router.push(miniWaiting ? '/mini/game' : '/mini')}
          />
          <View style={styles.pair}>
            <Button
              grow
              label={me ? `${me.username} · ${me.stats.standard.rating}` : 'Account'}
              accessibilityLabel={me ? `Your account, ${me.username}, rating ${me.stats.standard.rating}` : 'Account'}
              onPress={() => router.push('/account')}
            />
            <Button grow label="Board and pieces" onPress={() => router.push('/settings')} />
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: space.l, gap: space.l },
  title: { color: ui.text, fontSize: 36, fontWeight: '800', letterSpacing: -0.5 },
  pair: { flexDirection: 'row', gap: space.s },
  actions: { width: '100%', maxWidth: 440, gap: space.s },
});
