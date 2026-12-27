import { StyleSheet } from 'react-native';
import Svg, { G, Path, Polygon } from 'react-native-svg';
import type { Arrow } from '../learn/lessons';
import { ui } from '../theme/ui';

const STAR = 'M0 -10 L2.9 -3.4 L10 -2.7 L4.6 2 L6.2 9 L0 5.3 L-6.2 9 L-4.6 2 L-10 -2.7 L-2.9 -3.4 Z';
const COLOR = { good: '#7BE08F', bad: '#FF7A62' } as const;

interface Props {
  width: number;
  height: number;
  /** The middle of a square, and how wide it is drawn. */
  spot(square: string): { x: number; y: number; cell: number };
}

/** Stars to collect, on the board and under the pieces. */
export function BoardStars({ width, height, spot, stars }: Props & { stars: readonly string[] }) {
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
      {stars.map((square) => {
        const { x, y, cell } = spot(square);
        return (
          <G key={square} transform={`translate(${x} ${y}) scale(${cell / 30})`}>
            <Path d={STAR} fill={ui.accent} stroke="#5A3B08" strokeWidth={1.6} strokeLinejoin="round" />
          </G>
        );
      })}
    </Svg>
  );
}

/**
 * Stars on squares that hold a piece, drawn over the pieces so nothing hides them.
 * They are kept inside the picture, even on the far row.
 */
export function PieceStars({ width, height, stars }: Pick<Props, 'width' | 'height'> & { stars: readonly { square: string; x: number; y: number; size: number }[] }) {
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
      {stars.map(({ square, x, y, size }) => {
        const r = size / 2 + 1;
        return (
          <G key={square} transform={`translate(${Math.min(width - r, Math.max(r, x))} ${Math.max(r, y)}) scale(${size / 20})`}>
            <Path d={STAR} fill="#FFD24A" stroke="#3B2503" strokeWidth={2.4} strokeLinejoin="round" />
          </G>
        );
      })}
    </Svg>
  );
}

/** Arrows from one square to another, over the pieces. */
export function BoardArrows({ width, height, spot, arrows }: Props & { arrows: readonly Arrow[] }) {
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
      {arrows.map(({ from, to, tone = 'good' }) => {
        const [a, b] = [spot(from), spot(to)];
        const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const [ux, uy] = [(b.x - a.x) / length, (b.y - a.y) / length];
        const cell = (a.cell + b.cell) / 2;
        const at = (along: number, side: number) => `${a.x + ux * along - uy * side},${a.y + uy * along + ux * side}`;
        const [half, head, neck] = [cell * 0.09, cell * 0.24, length - cell * 0.4];
        return (
          <Polygon
            key={from + to + tone}
            points={[at(cell * 0.2, half), at(neck, half), at(neck, head), at(length, 0), at(neck, -head), at(neck, -half), at(cell * 0.2, -half)].join(' ')}
            fill={COLOR[tone]}
            fillOpacity={0.86}
            stroke="rgba(0,0,0,0.55)"
            strokeWidth={1}
            strokeLinejoin="round"
          />
        );
      })}
    </Svg>
  );
}
