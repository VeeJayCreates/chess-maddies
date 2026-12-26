import type { PieceType } from '@chess/core';
import { View } from 'react-native';
import { PIECE_THEMES } from '../theme/board-themes';
import { PieceIcon } from './PieceIcon';

const COLORS = ['#5B8C6E', '#B4694A', '#4F7CAC', '#8A5FA8', '#C09237', '#5F6B78'];
export const AVATARS = ['n', 'k', 'q', 'r', 'b', 'p'].flatMap((piece) => COLORS.map((_, i) => `${piece}${i}`));

/** A player's picture: a piece on a colour. Nothing is uploaded, so there is nothing to moderate. */
export function Avatar({ id, size }: { id: string; size: number }) {
  return (
    <View
      style={{ width: size, height: size, borderRadius: size / 4, backgroundColor: COLORS[Number(id[1])] ?? COLORS[0], alignItems: 'center', justifyContent: 'center' }}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <PieceIcon color="w" type={id[0] as PieceType} size={size * 0.82} theme={PIECE_THEMES[0]!} />
    </View>
  );
}
