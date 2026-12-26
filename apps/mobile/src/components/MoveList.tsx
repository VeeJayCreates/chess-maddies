import type { PlayedMove } from '@chess/core';
import { useRef } from 'react';
import { ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { radius, space, ui } from '../theme/ui';

/** Move history in standard notation, wrapped into numbered pairs and kept scrolled to the end. */
export function MoveList({ moves }: { moves: PlayedMove[] }) {
  const scroll = useRef<ScrollViewInstance>(null);
  const pairs: string[][] = [];
  for (let i = 0; i < moves.length; i += 2) pairs.push(moves.slice(i, i + 2).map((m) => m.san));
  return (
    <ScrollView
      ref={scroll}
      style={styles.box}
      contentContainerStyle={styles.content}
      onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
    >
      {pairs.length === 0 && <Text style={styles.empty}>Moves will appear here.</Text>}
      {pairs.map((pair, i) => (
        <View key={i} style={styles.pair}>
          <Text style={styles.number}>{i + 1}.</Text>
          {pair.map((san, j) => (
            <Text key={j} style={[styles.san, i * 2 + j === moves.length - 1 && { color: ui.accent }]}>{san}</Text>
          ))}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // May shrink away on small phones, where the result banner needs the space.
  box: { flex: 1, minHeight: 0, borderRadius: radius.s, backgroundColor: ui.surface },
  content: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.m, rowGap: space.xs, padding: space.m },
  pair: { flexDirection: 'row', gap: 6 },
  number: { color: ui.muted, fontSize: 14, fontVariant: ['tabular-nums'] },
  san: { color: ui.text, fontSize: 14, fontWeight: '600' },
  empty: { color: ui.muted, fontSize: 14 },
});
