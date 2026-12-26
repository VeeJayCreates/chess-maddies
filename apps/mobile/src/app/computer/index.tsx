import type { Color } from '@chess/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '../../components/Button';
import { DEFAULT_LEVEL, LEVELS } from '../../engine/levels';
import { ComputerGame } from '../../game/computer-game';
import { KEYS, store } from '../../storage/storage';
import { radius, space, ui } from '../../theme/ui';

type Side = Color | 'random';
const SIDES: [Side, string][] = [['w', 'White'], ['random', 'Random'], ['b', 'Black']];

export default function ComputerSetup() {
  const [level, setLevel] = useState(DEFAULT_LEVEL);
  const [side, setSide] = useState<Side>('w');

  const start = async () => {
    const color = side === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : side;
    await store(KEYS.computerGame, new ComputerGame(color, level).save());
    router.replace('/computer/game');
  };

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['bottom', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.page}>
        <Text style={styles.heading} accessibilityRole="header">Difficulty</Text>
        <View style={styles.list} accessibilityRole="radiogroup">
          {LEVELS.map((l) => (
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
        <View style={styles.sides} accessibilityRole="radiogroup">
          {SIDES.map(([id, name]) => (
            <Pressable
              key={id}
              accessibilityRole="radio"
              accessibilityState={{ checked: id === side }}
              onPress={() => setSide(id)}
              style={[styles.side, id === side && styles.chosen]}
            >
              <Text style={styles.name}>{name}</Text>
            </Pressable>
          ))}
        </View>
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
  sides: { flexDirection: 'row', gap: space.s },
  side: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: radius.s, backgroundColor: ui.surface, borderWidth: 1.5, borderColor: 'transparent' },
  footer: { ...column, padding: space.l, paddingTop: space.s },
});
