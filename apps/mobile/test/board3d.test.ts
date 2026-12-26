import { describe, expect, it } from 'vitest';
import layout from '../assets/3d/layout.json';
import { cellToSquare } from '../src/components/board-geometry';
import { AIM, makeProjection, nearestTarget, squareSpot, type Target } from '../src/components/board3d-geometry';

const WIDTH = 390;
const boards = [8, 5].map((n) => {
  const { corners } = layout.boards[String(n) as '8' | '5'];
  const size = { files: n, ranks: n };
  return { n, size, view: makeProjection(corners.map(([x, y]) => ({ x: x! * WIDTH, y: y! * WIDTH })), size) };
});

describe.each(boards)('the tilted $n by $n board', ({ n, size, view }) => {
  const squares = Array.from({ length: n * n }, (_, i) => cellToSquare(i % n, Math.floor(i / n), 'w', size)!);

  it('finds the square under every point it draws', () => {
    for (let row = 0.05; row < n; row += 0.3) {
      for (let col = 0.05; col < n; col += 0.3) {
        const p = view.toScreen(col, row);
        const back = view.toBoard(p.x, p.y);
        expect(back.col).toBeCloseTo(col, 6);
        expect(back.row).toBeCloseTo(row, 6);
      }
    }
  });

  it('draws nearer squares bigger, and keeps every square big enough to tap', () => {
    for (let row = 1; row < n; row++) expect(view.cellWidth(row)).toBeGreaterThan(view.cellWidth(row - 1));
    expect(view.cellWidth(0)).toBeGreaterThan(34);
  });

  it('puts each side at the bottom for its own player', () => {
    const last = `a${n}`;
    expect(squareSpot('a1', 'w', size, view).y).toBeGreaterThan(squareSpot(last, 'w', size, view).y);
    expect(squareSpot('a1', 'b', size, view).y).toBeLessThan(squareSpot(last, 'b', size, view).y);
  });

  it.each(['w', 'b'] as const)('lets any piece be tapped on a crowded board, playing %s', (side) => {
    const spot = (s: string) => squareSpot(s, side, size, view);
    for (const type of Object.keys(AIM) as (keyof typeof AIM)[]) {
      const targets: Target[] = squares.map((square) => ({ square, aim: AIM[type] }));
      for (const square of squares) {
        const s = spot(square);
        // The middle of the piece, and its foot.
        expect(nearestTarget({ x: s.x, y: s.y - AIM[type] * s.cell }, targets, spot)).toBe(square);
        expect(nearestTarget(s, targets, spot)).toBe(square);
      }
    }
  });
});

describe('tapping between pieces', () => {
  const { size, view } = boards[0]!;
  const spot = (s: string) => squareSpot(s, 'w', size, view);

  it('takes a legal square even when a tall piece in front covers part of it', () => {
    const targets = [{ square: 'e1', aim: AIM.k }, { square: 'e2', aim: 0 }];
    expect(nearestTarget(spot('e2'), targets, spot)).toBe('e2');
  });

  it('is nobody when nothing that can be tapped is near', () => {
    expect(nearestTarget(spot('e5'), [{ square: 'e1', aim: AIM.k }], spot)).toBeNull();
  });
});
