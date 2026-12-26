import type { PlayedMove } from '@chess/core';
import { useRef } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { font, radius, space, ui } from '../theme/ui';
import { Text } from './Text';

export const MOVES_HEIGHT = 42;

/** Move history in standard notation on one line, kept scrolled to the latest move. */
export function MoveList({ moves }: { moves: PlayedMove[] }) {
  const scroll = useRef<ScrollViewInstance>(null);
  return (
    <View style={styles.box}>
      <ScrollView
        ref={scroll}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.content}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
      >
        {moves.length === 0 && <Text style={styles.number}>Moves will appear here</Text>}
        {moves.map((m, i) => (
          <View key={i} style={styles.move}>
            {i % 2 === 0 && <Text style={styles.number}>{i / 2 + 1}.</Text>}
            <View style={[styles.san, i === moves.length - 1 && styles.last]}>
              <Text style={[styles.text, i === moves.length - 1 && { color: ui.accentLight }]}>{m.san}</Text>
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { height: MOVES_HEIGHT, borderRadius: radius.s, backgroundColor: 'rgba(0,0,0,0.26)', overflow: 'hidden' },
  content: { alignItems: 'center', paddingHorizontal: space.m },
  move: { flexDirection: 'row', alignItems: 'center' },
  number: { color: ui.muted, fontSize: 14, fontVariant: ['tabular-nums'], marginLeft: 6, marginRight: 2 },
  san: { paddingHorizontal: 7, paddingVertical: 3, borderRadius: 7 },
  last: { backgroundColor: 'rgba(231,188,108,0.16)' },
  text: { fontSize: 15, fontFamily: font.semi },
});
