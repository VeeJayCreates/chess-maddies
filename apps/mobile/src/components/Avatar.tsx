import type { PieceType } from '@chess/core';
import { LinearGradient } from 'expo-linear-gradient';
import { PieceArt } from './PieceArt';

const COLORS = [
  ['#7FB391', '#3E6B50'], ['#D08B6A', '#8A4229'], ['#76A3CF', '#345A83'],
  ['#AE84CB', '#623E7D'], ['#DDB561', '#90661C'], ['#8E9BA9', '#464F5A'],
] as const;
export const AVATARS = ['n', 'k', 'q', 'r', 'b', 'p'].flatMap((piece) => COLORS.map((_, i) => `${piece}${i}`));

/** A player's picture: a piece on a colour. Nothing is uploaded, so there is nothing to moderate. */
export function Avatar({ id, size }: { id: string; size: number }) {
  return (
    <LinearGradient
      colors={COLORS[Number(id[1])] ?? COLORS[0]}
      style={{ width: size, height: size, borderRadius: size * 0.28, alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden' }}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <PieceArt color="w" type={id[0] as PieceType} size={size * 1.08} theme="classic" />
    </LinearGradient>
  );
}
