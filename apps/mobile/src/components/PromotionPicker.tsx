import type { Color, PromotionPiece } from '@chess/core';
import { Pressable, StyleSheet, View } from 'react-native';
import type { PieceTheme } from '../theme/board-themes';
import { font, radius, space, ui } from '../theme/ui';
import { PieceArt } from './PieceArt';
import { Press } from './Press';
import { Text } from './Text';

const CHOICES: [PromotionPiece, string][] = [['q', 'Queen'], ['r', 'Rook'], ['b', 'Bishop'], ['n', 'Knight']];

interface Props {
  color: Color;
  cell: number;
  theme: PieceTheme;
  onPick(piece: PromotionPiece | null): void;
}

export function PromotionPicker({ color, cell, theme, onPick }: Props) {
  const size = Math.min(Math.max(cell * 1.9, 76), 120);
  return (
    <Pressable style={styles.shade} onPress={() => onPick(null)} accessibilityLabel="Cancel promotion">
      <View style={styles.card} accessibilityViewIsModal>
        <Text style={styles.title}>Promote to</Text>
        <View style={styles.row}>
          {CHOICES.map(([type, name]) => (
            <Press key={type} accessibilityRole="button" accessibilityLabel={name} onPress={() => onPick(type)} style={styles.choice}>
              <View style={{ alignItems: 'center', paddingHorizontal: space.xs, paddingBottom: space.xs }}>
                <PieceArt color={color} type={type} size={size} theme={theme.id} />
                <Text style={styles.name}>{name}</Text>
              </View>
            </Press>
          ))}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  shade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(4,9,7,0.62)', alignItems: 'center', justifyContent: 'center', zIndex: 200, borderRadius: radius.s },
  card: { backgroundColor: ui.surface, borderRadius: radius.m, borderWidth: 1, borderColor: ui.shine, padding: space.m, gap: space.s },
  title: { fontSize: 20, fontFamily: font.display, textAlign: 'center' },
  row: { flexDirection: 'row', gap: 6 },
  choice: { backgroundColor: '#6F7F6E', borderRadius: radius.s },
  name: { fontSize: 13, fontFamily: font.semi },
});
