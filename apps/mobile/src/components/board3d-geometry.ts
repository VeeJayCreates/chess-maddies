import type { Color } from '@chess/core';
import { squareToCell, type BoardSize } from './board-geometry';

export interface Point {
  x: number;
  y: number;
}

export interface Projection {
  /** From columns and rows (0,0 is the far left corner) to the screen. */
  toScreen(col: number, row: number): Point;
  toBoard(x: number, y: number): { col: number; row: number };
  /** How wide one square looks at this row. */
  cellWidth(row: number): number;
}

/**
 * How a tilted board lands on the screen. `corners` are the playing area's corners: far left, far
 * right, near right, near left. This is the standard square-to-quadrilateral projection.
 */
export function makeProjection(corners: readonly Point[], { files, ranks }: BoardSize): Projection {
  const [p0, p1, p2, p3] = corners as [Point, Point, Point, Point];
  const dx1 = p1.x - p2.x;
  const dx2 = p3.x - p2.x;
  const sx = p0.x - p1.x + p2.x - p3.x;
  const dy1 = p1.y - p2.y;
  const dy2 = p3.y - p2.y;
  const sy = p0.y - p1.y + p2.y - p3.y;
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / det;
  const h = (dx1 * sy - sx * dy1) / det;
  const a = p1.x - p0.x + g * p1.x;
  const b = p3.x - p0.x + h * p3.x;
  const c = p0.x;
  const d = p1.y - p0.y + g * p1.y;
  const e = p3.y - p0.y + h * p3.y;
  const f = p0.y;

  const toScreen = (col: number, row: number) => {
    const u = col / files;
    const v = row / ranks;
    const w = g * u + h * v + 1;
    return { x: (a * u + b * v + c) / w, y: (d * u + e * v + f) / w };
  };
  const toBoard = (x: number, y: number) => {
    const u = (e - f * h) * x + (c * h - b) * y + (b * f - c * e);
    const v = (f * g - d) * x + (a - c * g) * y + (c * d - a * f);
    const w = (d * h - e * g) * x + (b * g - a * h) * y + (a * e - b * d);
    return { col: (u / w) * files, row: (v / w) * ranks };
  };
  const cellWidth = (row: number) => {
    const middle = Math.floor(files / 2);
    return toScreen(middle + 1, row).x - toScreen(middle, row).x;
  };
  return { toScreen, toBoard, cellWidth };
}

/** Where the middle of a square is, and how big things standing on it look. */
export function squareSpot(square: string, side: Color, size: BoardSize, view: Projection) {
  const { col, row } = squareToCell(square, side, size);
  return { ...view.toScreen(col + 0.5, row + 0.5), cell: view.cellWidth(row + 0.5), row };
}

/** How far up from its foot people aim when they tap a piece, in squares. */
export const AIM = { p: 0.16, n: 0.22, b: 0.28, r: 0.22, q: 0.3, k: 0.32 } as const;
const REACH = 0.66;

export interface Target {
  square: string;
  /** Height of the piece standing there, or 0 for an empty square. */
  aim: number;
}

/**
 * Tall pieces cover part of the square behind them, so a tap can mean the piece or that square.
 * The nearest thing that could be tapped wins; otherwise it's simply the square under the finger.
 */
export function nearestTarget(
  at: Point,
  targets: readonly Target[],
  spot: (square: string) => Point & { cell: number },
): string | null {
  let best: string | null = null;
  let bestDistance = REACH;
  for (const { square, aim } of targets) {
    const s = spot(square);
    const distance = Math.hypot(at.x - s.x, at.y - (s.y - aim * s.cell)) / s.cell;
    if (distance < bestDistance) {
      best = square;
      bestDistance = distance;
    }
  }
  return best;
}
