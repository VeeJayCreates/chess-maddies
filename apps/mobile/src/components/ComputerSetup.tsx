import { computerPoints, type Color, type ComputerMode, type PieceType } from '@chess/core';
import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSettings } from '../storage/SettingsProvider';
import { font, radius, space, ui } from '../theme/ui';
import { Button } from './Button';
import { ChoiceRow } from './ChoiceRow';
import { PieceArt } from './PieceArt';
import { Press } from './Press';
import { Heading, Screen } from './Screen';
import { SidePicture } from './SidePicture';
import { Text } from './Text';

type Side = Color | 'random';
const SIDES: [Side, string][] = [['w', 'White'], ['random', 'Random'], ['b', 'Black']];
/** Stronger levels get stronger pieces. */
const RANKS: PieceType[] = ['p', 'n', 'b', 'r', 'q', 'k'];

const prize = (mode: ComputerMode, level: number) => computerPoints(mode, level, { over: true, winner: 'w', reason: 'checkmate' }, 'w');

interface Props {
  levels: readonly { id: number; name: string; blurb: string }[];
  defaultLevel: number;
  mode: ComputerMode;
  onStart(color: Color, level: number): void;
  /** Shown above the choices. */
  children?: ReactNode;
}

/** Choosing a level and a side before playing the computer. */
export function ComputerSetup({ levels, defaultLevel, mode, onStart, children }: Props) {
  const { pieceTheme } = useSettings();
  const [level, setLevel] = useState(defaultLevel);
  const [side, setSide] = useState<Side>('w');
  const start = () => onStart(side === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : side, level);

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.page}>
        {children}
        <Heading>Your side</Heading>
        <ChoiceRow<Side>
          choices={SIDES}
          value={side}
          onChange={setSide}
          label="Your side"
          picture={(id) => <SidePicture side={id} />}
        />
        <Heading>Opponent</Heading>
        <View style={styles.list} accessibilityRole="radiogroup">
          {levels.map((l, i) => {
            const chosen = l.id === level;
            return (
              <Press
                key={l.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: chosen }}
                accessibilityLabel={`${l.name}. ${l.blurb}. ${prize(mode, l.id)} points for a win`}
                onPress={() => setLevel(l.id)}
                style={[styles.level, chosen && styles.chosen]}
              >
                <View style={styles.inside}>
                  <View style={styles.piece}>
                    <PieceArt color="b" type={RANKS[Math.round((i / (levels.length - 1)) * (RANKS.length - 1))]!} size={44} theme={pieceTheme.id} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.name, chosen && { color: ui.accentLight }]}>{l.name}</Text>
                    <Text style={styles.blurb}>{l.blurb}</Text>
                    <Text style={styles.prize}>{prize(mode, l.id)} points for a win</Text>
                  </View>
                  <View style={styles.meter}>
                    {levels.map((m, j) => (
                      <View key={m.id} style={[styles.bar, { height: 6 + (j * 16) / levels.length }, j <= i && { backgroundColor: ui.accent }]} />
                    ))}
                  </View>
                </View>
              </Press>
            );
          })}
        </View>
      </ScrollView>
      <View style={styles.footer}>
        <Button kind="primary" icon="play" label="Start game" onPress={start} />
      </View>
    </Screen>
  );
}

const column = { width: '100%', maxWidth: 520, alignSelf: 'center' } as const;
const styles = StyleSheet.create({
  page: { ...column, padding: space.l, gap: space.m },
  list: { gap: space.s },
  level: { borderRadius: radius.s + 2, backgroundColor: ui.surface, borderWidth: 1.5, borderColor: ui.shine },
  chosen: { borderColor: ui.accent, backgroundColor: ui.raised },
  inside: { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 76, paddingRight: space.l, paddingLeft: space.s },
  piece: { width: 44, height: 44, borderRadius: 12, backgroundColor: '#B8A27C', alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden' },
  name: { fontSize: 17, lineHeight: 22, fontFamily: font.semi },
  blurb: { color: ui.muted, fontSize: 14, lineHeight: 19 },
  prize: { color: ui.accent, fontSize: 13, lineHeight: 18, fontFamily: font.semi },
  meter: { flexDirection: 'row', alignItems: 'flex-end', gap: 2 },
  bar: { width: 3, borderRadius: 2, backgroundColor: '#3D5347' },
  footer: { ...column, paddingHorizontal: space.l, paddingVertical: space.m },
});
