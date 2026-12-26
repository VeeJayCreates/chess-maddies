import { StandardGame } from '@chess/core';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Board } from '../components/Board';
import { Button } from '../components/Button';
import { PieceIcon } from '../components/PieceIcon';
import { useSettings } from '../storage/SettingsProvider';
import { BOARD_THEMES, PIECE_THEMES } from '../theme/board-themes';
import { radius, space, ui } from '../theme/ui';

export default function SettingsScreen() {
  const { boardTheme, pieceTheme, update } = useSettings();
  const { width } = useWindowDimensions();
  const preview = useMemo(() => {
    const game = new StandardGame();
    game.move({ from: 'e2', to: 'e4' });
    return game.snapshot();
  }, []);

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['bottom', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.page}>
        <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <Board
            width={Math.min(width - space.l * 2, 320)}
            snapshot={preview}
            side="w"
            movable={null}
            destinations={() => []}
            needsPromotion={() => false}
            onMove={() => false}
            boardTheme={boardTheme}
            pieceTheme={pieceTheme}
          />
        </View>
        <Text style={styles.heading} accessibilityRole="header">Board</Text>
        <View style={styles.row} accessibilityRole="radiogroup">
          {BOARD_THEMES.map((t) => (
            <Pressable
              key={t.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: t.id === boardTheme.id }}
              accessibilityLabel={`${t.name} board`}
              onPress={() => update({ boardTheme: t.id })}
              style={[styles.option, t.id === boardTheme.id && styles.chosen]}
            >
              <View style={styles.swatch}>
                <View style={{ flex: 1, height: 40, backgroundColor: t.light }} />
                <View style={{ flex: 1, height: 40, backgroundColor: t.dark }} />
              </View>
              <Text style={styles.name}>{t.name}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.heading} accessibilityRole="header">Pieces</Text>
        <View style={styles.row} accessibilityRole="radiogroup">
          {PIECE_THEMES.map((t) => (
            <Pressable
              key={t.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: t.id === pieceTheme.id }}
              accessibilityLabel={`${t.name} pieces`}
              onPress={() => update({ pieceTheme: t.id })}
              style={[styles.option, t.id === pieceTheme.id && styles.chosen]}
            >
              <View style={[styles.swatch, { backgroundColor: boardTheme.light }]}>
                <PieceIcon color="w" type="n" size={32} theme={t} />
                <PieceIcon color="b" type="n" size={32} theme={t} />
              </View>
              <Text style={styles.name}>{t.name}</Text>
            </Pressable>
          ))}
        </View>
        <Button label="Licences" onPress={() => router.push('/licences')} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { alignItems: 'center', width: '100%', maxWidth: 520, alignSelf: 'center', padding: space.l, gap: space.m },
  heading: { color: ui.text, fontSize: 18, fontWeight: '700', alignSelf: 'flex-start' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s, width: '100%' },
  option: { flexGrow: 1, flexBasis: 72, alignItems: 'center', gap: space.xs, paddingVertical: space.s, borderRadius: radius.s, backgroundColor: ui.surface, borderWidth: 1.5, borderColor: 'transparent' },
  chosen: { borderColor: ui.accent, backgroundColor: ui.raised },
  swatch: { width: 68, height: 40, borderRadius: 6, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', alignContent: 'stretch' },
  name: { color: ui.text, fontSize: 13, fontWeight: '600' },
});
