import type { Piece } from '@chess/core';
import { memo } from 'react';
import { Image } from 'react-native';
import { PIECE_ART } from '../theme/art';

/** A rendered piece on its own. `size` is its height; tall and short pieces keep their proportions. */
export const PieceArt = memo(function PieceArt({ color, type, theme, size }: Piece & { theme: string; size: number }) {
  return (
    <Image
      source={PIECE_ART[theme]![`${color}${type}`]}
      style={{ width: size * 0.677, height: size }}
      resizeMode="contain"
      fadeDuration={0}
      accessible={false}
    />
  );
});
