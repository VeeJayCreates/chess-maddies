import type { Color } from '@chess/core';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { radius, space, ui } from '../theme/ui';
import { Button } from './Button';
import { ChoiceRow } from './ChoiceRow';

type Side = Color | 'random';
const SIDES: [Side, string][] = [['w', 'White'], ['random', 'Random'], ['b', 'Black']];

interface Props {
  levels: readonly { id: number; name: string; blurb: string }[];
  defaultLevel: number;
  onStart(color: Color, level: number): void;
  /** Shown above the choices. */
  children?: ReactNode;
}

/** Choosing a level and a side before playing the computer. */
export function ComputerSetup({ levels, defaultLevel, onStart, children }: Props) {
  const [level, setLevel] = useState(defaultLevel);
  const [side, setSide] = useState<Side>('w');
  const start = () => onStart(side === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : side, level);

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['bottom', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.page}>
        {children}
        <Text style={styles.heading} accessibilityRole="header">Difficulty</Text>
        <View style={styles.list} accessibilityRole="radiogroup">
          {levels.map((l) => (
            <Pressable
              key={l.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: l.id === level }}
              accessibilityLabel={`${l.name}. ${l.blurb}`}
              onPress={() => setLevel(l.id)}
              style={[styles.level, l.id === level && styles.chosen]}
            >
              <Text style={styles.name}>{l.name}</Text>
              <Text style={styles.blurb}>{l.blurb}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.heading} accessibilityRole="header">Your side</Text>
        <ChoiceRow<Side> choices={SIDES} value={side} onChange={setSide} label="Your side" />
      </ScrollView>
      <View style={styles.footer}>
        <Button kind="primary" label="Start game" onPress={start} />
      </View>
    </SafeAreaView>
  );
}

const column = { width: '100%', maxWidth: 520, alignSelf: 'center' } as const;
const styles = StyleSheet.create({
  page: { ...column, padding: space.l, gap: space.m },
  heading: { color: ui.text, fontSize: 18, fontWeight: '700' },
  list: { gap: space.xs },
  level: { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 48, paddingHorizontal: space.m, borderRadius: radius.s, backgroundColor: ui.surface, borderWidth: 1.5, borderColor: 'transparent' },
  chosen: { borderColor: ui.accent, backgroundColor: ui.raised },
  name: { color: ui.text, fontSize: 15, fontWeight: '700' },
  blurb: { color: ui.muted, fontSize: 13, flex: 1, textAlign: 'right' },
  footer: { ...column, padding: space.l, paddingTop: space.s },
});
