import type { Color, PieceType } from '@chess/core';
import type { ImageSourcePropType } from 'react-native';

// Pictures rendered by art/render.py. Each one is listed because the bundler needs literal paths.

type Set = Record<`${Color}${PieceType}`, ImageSourcePropType>;

export const PIECE_ART: Record<string, Set> = {
  boxwood: {
    wp: require('../../assets/3d/pieces/boxwood-wp.webp'),
    wn: require('../../assets/3d/pieces/boxwood-wn.webp'),
    wb: require('../../assets/3d/pieces/boxwood-wb.webp'),
    wr: require('../../assets/3d/pieces/boxwood-wr.webp'),
    wq: require('../../assets/3d/pieces/boxwood-wq.webp'),
    wk: require('../../assets/3d/pieces/boxwood-wk.webp'),
    bp: require('../../assets/3d/pieces/boxwood-bp.webp'),
    bn: require('../../assets/3d/pieces/boxwood-bn.webp'),
    bb: require('../../assets/3d/pieces/boxwood-bb.webp'),
    br: require('../../assets/3d/pieces/boxwood-br.webp'),
    bq: require('../../assets/3d/pieces/boxwood-bq.webp'),
    bk: require('../../assets/3d/pieces/boxwood-bk.webp'),
  },
  classic: {
    wp: require('../../assets/3d/pieces/classic-wp.webp'),
    wn: require('../../assets/3d/pieces/classic-wn.webp'),
    wb: require('../../assets/3d/pieces/classic-wb.webp'),
    wr: require('../../assets/3d/pieces/classic-wr.webp'),
    wq: require('../../assets/3d/pieces/classic-wq.webp'),
    wk: require('../../assets/3d/pieces/classic-wk.webp'),
    bp: require('../../assets/3d/pieces/classic-bp.webp'),
    bn: require('../../assets/3d/pieces/classic-bn.webp'),
    bb: require('../../assets/3d/pieces/classic-bb.webp'),
    br: require('../../assets/3d/pieces/classic-br.webp'),
    bq: require('../../assets/3d/pieces/classic-bq.webp'),
    bk: require('../../assets/3d/pieces/classic-bk.webp'),
  },
  royal: {
    wp: require('../../assets/3d/pieces/royal-wp.webp'),
    wn: require('../../assets/3d/pieces/royal-wn.webp'),
    wb: require('../../assets/3d/pieces/royal-wb.webp'),
    wr: require('../../assets/3d/pieces/royal-wr.webp'),
    wq: require('../../assets/3d/pieces/royal-wq.webp'),
    wk: require('../../assets/3d/pieces/royal-wk.webp'),
    bp: require('../../assets/3d/pieces/royal-bp.webp'),
    bn: require('../../assets/3d/pieces/royal-bn.webp'),
    bb: require('../../assets/3d/pieces/royal-bb.webp'),
    br: require('../../assets/3d/pieces/royal-br.webp'),
    bq: require('../../assets/3d/pieces/royal-bq.webp'),
    bk: require('../../assets/3d/pieces/royal-bk.webp'),
  },
};

export const SHADOW_ART: Record<PieceType, ImageSourcePropType> = {
  p: require('../../assets/3d/pieces/shadow-p.webp'),
  n: require('../../assets/3d/pieces/shadow-n.webp'),
  b: require('../../assets/3d/pieces/shadow-b.webp'),
  r: require('../../assets/3d/pieces/shadow-r.webp'),
  q: require('../../assets/3d/pieces/shadow-q.webp'),
  k: require('../../assets/3d/pieces/shadow-k.webp'),
};

/** By theme, then by squares along a side. */
export const BOARD_ART: Record<string, Record<number, ImageSourcePropType>> = {
  walnut: { 8: require('../../assets/3d/boards/walnut-8.webp'), 5: require('../../assets/3d/boards/walnut-5.webp') },
  tournament: { 8: require('../../assets/3d/boards/tournament-8.webp'), 5: require('../../assets/3d/boards/tournament-5.webp') },
  ocean: { 8: require('../../assets/3d/boards/ocean-8.webp'), 5: require('../../assets/3d/boards/ocean-5.webp') },
  slate: { 8: require('../../assets/3d/boards/slate-8.webp'), 5: require('../../assets/3d/boards/slate-5.webp') },
};

export const SCENE_ART = {
  hero: require('../../assets/3d/scenes/hero.webp') as ImageSourcePropType,
  computer: require('../../assets/3d/scenes/computer.webp') as ImageSourcePropType,
  online: require('../../assets/3d/scenes/online.webp') as ImageSourcePropType,
  local: require('../../assets/3d/scenes/local.webp') as ImageSourcePropType,
  mini: require('../../assets/3d/scenes/mini.webp') as ImageSourcePropType,
};
