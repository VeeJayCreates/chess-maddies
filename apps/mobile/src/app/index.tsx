import { StandardGame } from '@chess/core';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Board } from '../components/Board';
import { Button } from '../components/Button';
import { levelById } from '../engine/levels';
import { ComputerGame, type SavedComputerGame } from '../game/computer-game';
import { useSettings } from '../storage/SettingsProvider';
import { KEYS, load } from '../storage/storage';
import { space, ui } from '../theme/ui';

export default function Home() {
  const { boardTheme, pieceTheme } = useSettings();
  const { width, height } = useWindowDimensions();
  const [saved, setSaved] = useState<ComputerGame | null>(null);

  useFocusEffect(
    useCallback(() => {
      let current = true;
      load<SavedComputerGame>(KEYS.computerGame).then((s) => {
        const game = s && ComputerGame.restore(s);
        const state = game?.getState().snapshot;
        if (current) setSaved(game && state && !state.result.over && state.moves.length > 0 ? game : null);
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
          <Button label="Board and pieces" onPress={() => router.push('/settings')} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: space.l, gap: space.l },
  title: { color: ui.text, fontSize: 36, fontWeight: '800', letterSpacing: -0.5 },
  actions: { width: '100%', maxWidth: 440, gap: space.s },
});
