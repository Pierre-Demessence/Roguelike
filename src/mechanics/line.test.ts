import { bresenhamLine, hasLineOfSight } from '@pierre/ecs/modules/grid-based';
import { describe, expect, it } from 'vitest';

import { createTestMap } from '@/test/helpers';
import { TileMaterialId } from '@/types';

describe('bresenhamLine', () => {
  it('returns a single point for same start and end', () => {
    expect(bresenhamLine(5, 5, 5, 5)).toEqual([{ x: 5, y: 5 }]);
  });

  it('traces a horizontal line', () => {
    const line = bresenhamLine(0, 0, 4, 0);
    expect(line).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
      { x: 3, y: 0 },
      { x: 4, y: 0 },
    ]);
  });

  it('traces a vertical line', () => {
    const line = bresenhamLine(0, 0, 0, 3);
    expect(line).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 1 },
      { x: 0, y: 2 },
      { x: 0, y: 3 },
    ]);
  });

  it('traces a diagonal line', () => {
    const line = bresenhamLine(0, 0, 3, 3);
    expect(line).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 1 },
      { x: 2, y: 2 },
      { x: 3, y: 3 },
    ]);
  });

  it('traces a steep line (dy > dx)', () => {
    const line = bresenhamLine(0, 0, 1, 4);
    expect(line.at(0)).toEqual({ x: 0, y: 0 });
    expect(line.at(-1)).toEqual({ x: 1, y: 4 });
    expect(line.length).toBe(5);
  });

  it('traces a negative direction line', () => {
    const line = bresenhamLine(4, 4, 0, 0);
    expect(line.at(0)).toEqual({ x: 4, y: 4 });
    expect(line.at(-1)).toEqual({ x: 0, y: 0 });
  });

  it('produces the same number of tiles regardless of direction', () => {
    const forward = bresenhamLine(1, 1, 7, 4);
    const backward = bresenhamLine(7, 4, 1, 1);
    expect(forward.length).toBe(backward.length);
    expect(forward.at(0)).toEqual({ x: 1, y: 1 });
    expect(backward.at(0)).toEqual({ x: 7, y: 4 });
  });

  it('includes both endpoints', () => {
    const line = bresenhamLine(2, 3, 8, 5);
    expect(line.at(0)).toEqual({ x: 2, y: 3 });
    expect(line.at(-1)).toEqual({ x: 8, y: 5 });
  });
});

describe('hasLineOfSight', () => {
  it('returns true for open line on a flat map', () => {
    const map = createTestMap(20, 20);
    expect(hasLineOfSight(map, 1, 1, 10, 10)).toBe(true);
  });

  it('returns true when origin and target are the same tile', () => {
    const map = createTestMap(20, 20);
    expect(hasLineOfSight(map, 5, 5, 5, 5)).toBe(true);
  });

  it('returns true when adjacent tiles', () => {
    const map = createTestMap(20, 20);
    expect(hasLineOfSight(map, 5, 5, 6, 5)).toBe(true);
  });

  it('returns false when a wall blocks the middle', () => {
    const map = createTestMap(20, 20);
    // Place a wall at (5, 5) blocking the line from (0,5) to (10,5)
    map.tiles[5][5] = { blocked: true, blocksSight: true, explored: true, materialId: TileMaterialId.Flagstone, type: 1 as any, visible: true, visualSeed: 0 };
    expect(hasLineOfSight(map, 0, 5, 10, 5)).toBe(false);
  });

  it('ignores a wall at the origin tile', () => {
    const map = createTestMap(20, 20);
    map.tiles[0][0] = { blocked: true, blocksSight: true, explored: true, materialId: TileMaterialId.Flagstone, type: 1 as any, visible: true, visualSeed: 0 };
    expect(hasLineOfSight(map, 0, 0, 5, 0)).toBe(true);
  });

  it('ignores a wall at the destination tile', () => {
    const map = createTestMap(20, 20);
    map.tiles[0][10] = { blocked: true, blocksSight: true, explored: true, materialId: TileMaterialId.Flagstone, type: 1 as any, visible: true, visualSeed: 0 };
    expect(hasLineOfSight(map, 0, 0, 10, 0)).toBe(true);
  });
});
