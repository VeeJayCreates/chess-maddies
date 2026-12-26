import type { Color, PromotionPiece } from '@chess/core';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { PieceTheme } from '../theme/board-themes';
import { radius, space, ui } from '../theme/ui';
import { PieceIcon } from './PieceIcon';

const CHOICES: [PromotionPiece, string][] = [['q', 'Queen'], ['r', 'Rook'], ['b', 'Bishop'], ['n', 'Knight']];

interface Props {
  color: Color;
  cell: number;
  theme: PieceTheme;
  onPick(piece: PromotionPiece | null): void;
}

export function PromotionPicker({ color, cell, theme, onPick }: Props) {
  const size = Math.max(cell * 1.3, 52);
  return (
    <Pressable style={styles.shade} onPress={() => onPick(null)} accessibilityLabel="Cancel promotion">
      <View style={styles.card} accessibilityViewIsModal>
        <Text style={styles.title}>Promote to</Text>
        <View style={styles.row}>
          {CHOICES.map(([type, name]) => (
            <Pressable
              key={type}
              accessibilityRole="button"
              accessibilityLabel={name}
              onPress={() => onPick(type)}
              style={({ pressed }) => [styles.choice, pressed && { opacity: 0.6 }]}
            >
              <PieceIcon color={color} type={type} size={size} theme={theme} />
            </Pressable>
          ))}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  shade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', zIndex: 10 },
  card: { backgroundColor: ui.surface, borderRadius: radius.m, padding: space.m, gap: space.s },
  title: { color: ui.text, fontSize: 16, fontWeight: '700', textAlign: 'center' },
  row: { flexDirection: 'row', gap: space.xs },
  choice: { backgroundColor: '#C9CFC4', borderRadius: radius.s },
});
