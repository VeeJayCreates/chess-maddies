import { StandardGame } from '@chess/core';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Board } from '../components/Board';
import { Button } from '../components/Button';
import { ChoiceRow } from '../components/ChoiceRow';
import { openInfo } from '../components/InfoLink';
import { PieceArt } from '../components/PieceArt';
import { Press } from '../components/Press';
import { Card, Heading, Screen } from '../components/Screen';
import { SwitchRow } from '../components/Switch';
import { Text } from '../components/Text';
import { SERVER_URL } from '../online/config';
import { feedback } from '../sound/feedback';
import { useSettings } from '../storage/SettingsProvider';
import { BOARD_THEMES, PIECE_THEMES } from '../theme/board-themes';
import { font, radius, space, ui } from '../theme/ui';

const VIEWS = [['3d', '3D board'], ['flat', 'Flat board']] as const;

export default function SettingsScreen() {
  const { view, boardTheme, pieceTheme, sound, vibration, update } = useSettings();
  const { width } = useWindowDimensions();
  const preview = useMemo(() => {
    const game = new StandardGame();
    for (const [from, to] of [['e2', 'e4'], ['e7', 'e5'], ['g1', 'f3']] as const) game.move({ from, to });
    return game.snapshot();
  }, []);

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.page}>
        <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <Board
            width={Math.min(width - space.l * 2, 380)}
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
        <ChoiceRow choices={VIEWS} value={view} onChange={(v) => update({ view: v })} label="View" />

        <Card>
          <Heading>Board</Heading>
          <View style={styles.row} accessibilityRole="radiogroup">
            {BOARD_THEMES.map((t) => (
              <Option key={t.id} name={t.name} label={`${t.name} board`} chosen={t.id === boardTheme.id} onPress={() => update({ boardTheme: t.id })}>
                <View style={styles.swatch}>
                  <View style={{ flex: 1, backgroundColor: t.light }} />
                  <View style={{ flex: 1, backgroundColor: t.dark }} />
                </View>
              </Option>
            ))}
          </View>
          <Heading>Pieces</Heading>
          <View style={styles.row} accessibilityRole="radiogroup">
            {PIECE_THEMES.map((t) => (
              <Option key={t.id} name={t.name} label={`${t.name} pieces`} chosen={t.id === pieceTheme.id} onPress={() => update({ pieceTheme: t.id })}>
                <View style={styles.pair}>
                  <PieceArt color="w" type="n" size={64} theme={t.id} />
                  <PieceArt color="b" type="n" size={64} theme={t.id} />
                </View>
              </Option>
            ))}
          </View>
        </Card>

        <Card style={{ gap: 0 }}>
          <SwitchRow
            label="Sounds"
            icon="sound"
            value={sound}
            onChange={(on) => {
              update({ sound: on });
              // So you hear straight away what was switched on.
              if (on) setTimeout(() => feedback('capture'), 60);
            }}
          />
          <SwitchRow
            label="Vibration"
            icon="vibration"
            value={vibration}
            onChange={(on) => {
              update({ vibration: on });
              if (on) setTimeout(() => feedback('capture'), 60);
            }}
          />
        </Card>
        {SERVER_URL && <Button label="Privacy policy" icon="document" onPress={() => openInfo('privacy')} />}
        <Button label="Licences" icon="document" onPress={() => router.push('/licences')} />
      </ScrollView>
    </Screen>
  );
}

function Option({ name, label, chosen, onPress, children }: { name: string; label: string; chosen: boolean; onPress(): void; children: React.ReactNode }) {
  return (
    <Press accessibilityRole="radio" accessibilityState={{ checked: chosen }} accessibilityLabel={label} onPress={onPress} style={[styles.option, chosen && styles.chosen]}>
      <View style={styles.inside}>
        {children}
        <Text numberOfLines={1} style={[styles.name, chosen && { color: ui.accentLight }]}>{name}</Text>
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 520, alignSelf: 'center', padding: space.l, gap: space.l },
  row: { flexDirection: 'row', gap: space.s },
  option: { flex: 1, borderRadius: radius.s, borderWidth: 1.5, borderColor: 'transparent', backgroundColor: 'rgba(0,0,0,0.22)' },
  chosen: { borderColor: ui.accent, backgroundColor: ui.raised },
  inside: { alignItems: 'center', gap: 6, padding: 6, paddingBottom: space.s },
  swatch: { width: '100%', height: 44, borderRadius: 8, overflow: 'hidden', flexDirection: 'row' },
  pair: { flexDirection: 'row' },
  name: { fontSize: 13, fontFamily: font.semi },
});
