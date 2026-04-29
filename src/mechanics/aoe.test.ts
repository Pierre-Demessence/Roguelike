import type { TileId } from '@/types/tile';

import { describe, expect, it } from 'vitest';

import { createTestMap } from '@/test/helpers';

import {
  computeAffectedTiles,
  coneTiles,
  crossTiles,
  lineTiles,
  radiusTiles,
  singleTile,
  squareTiles,
} from './aoe';

function toSet(pts: { x: number; y: number }[]): Set<string> {
  return new Set(pts.map(p => `${p.x},${p.y}`));
}

describe('singleTile', () => {
  it('returns only the target tile', () => {
    expect(singleTile({ x: 3, y: 7 })).toEqual([{ x: 3, y: 7 }]);
  });
});

describe('radiusTiles', () => {
  it('returns the center for radius 0', () => {
    const tiles = radiusTiles({ x: 5, y: 5 }, 0);
    expect(tiles).toEqual([{ x: 5, y: 5 }]);
  });

  it('returns a circle of tiles for radius 1', () => {
    const tiles = radiusTiles({ x: 5, y: 5 }, 1);
    const set = toSet(tiles);
    expect(set.has('5,5')).toBe(true);
    expect(set.has('5,4')).toBe(true);
    expect(set.has('5,6')).toBe(true);
    expect(set.has('4,5')).toBe(true);
    expect(set.has('6,5')).toBe(true);
    // Diagonals at distance sqrt(2) ≈ 1.41 — included since 1*1 + 1*1 = 2 > 1
    expect(set.has('6,6')).toBe(false);
  });

  it('clamps to bounds', () => {
    const tiles = radiusTiles({ x: 0, y: 0 }, 2, { height: 10, width: 10 });
    const hasNegative = tiles.some(p => p.x < 0 || p.y < 0);
    expect(hasNegative).toBe(false);
  });
});

describe('coneTiles', () => {
  it('returns empty when origin equals target', () => {
    expect(coneTiles({ x: 5, y: 5 }, { x: 5, y: 5 }, 90, 3)).toEqual([]);
  });

  it('returns tiles in a cone pointing right', () => {
    const tiles = coneTiles({ x: 5, y: 5 }, { x: 10, y: 5 }, 90, 3);
    const set = toSet(tiles);
    // Tiles directly to the right should be included
    expect(set.has('6,5')).toBe(true);
    expect(set.has('7,5')).toBe(true);
    expect(set.has('8,5')).toBe(true);
    // Tiles behind the origin should not be included
    expect(set.has('4,5')).toBe(false);
    expect(set.has('3,5')).toBe(false);
  });

  it('clamps to bounds', () => {
    const tiles = coneTiles({ x: 0, y: 0 }, { x: 5, y: 0 }, 90, 5, { height: 10, width: 10 });
    const hasNegative = tiles.some(p => p.x < 0 || p.y < 0);
    expect(hasNegative).toBe(false);
  });
});

describe('lineTiles', () => {
  it('returns tiles along a line excluding origin', () => {
    const tiles = lineTiles({ x: 0, y: 0 }, { x: 4, y: 0 });
    expect(tiles).toEqual([
      { x: 1, y: 0 },
      { x: 2, y: 0 },
      { x: 3, y: 0 },
      { x: 4, y: 0 },
    ]);
  });

  it('respects maxLength', () => {
    const tiles = lineTiles({ x: 0, y: 0 }, { x: 10, y: 0 }, 3);
    expect(tiles.length).toBe(3);
  });

  it('stops at blocking tiles when enabled', () => {
    const map = createTestMap(20, 20);
    map.setTile(3, 0, 'basalt_wall' as TileId);
    const tiles = lineTiles({ x: 0, y: 0 }, { x: 6, y: 0 }, undefined, true, map);
    // Should include tiles up to and including the wall at (3,0)
    expect(tiles.length).toBe(3);
    expect(tiles.at(-1)).toEqual({ x: 3, y: 0 });
  });
});

describe('crossTiles', () => {
  it('returns center + 4 arms', () => {
    const tiles = crossTiles({ x: 5, y: 5 }, 2);
    const set = toSet(tiles);
    // Center
    expect(set.has('5,5')).toBe(true);
    // Up arm
    expect(set.has('5,4')).toBe(true);
    expect(set.has('5,3')).toBe(true);
    // Down arm
    expect(set.has('5,6')).toBe(true);
    expect(set.has('5,7')).toBe(true);
    // Left arm
    expect(set.has('4,5')).toBe(true);
    expect(set.has('3,5')).toBe(true);
    // Right arm
    expect(set.has('6,5')).toBe(true);
    expect(set.has('7,5')).toBe(true);
    // Total: 1 center + 4 arms × 2 = 9
    expect(tiles.length).toBe(9);
  });

  it('clamps to bounds', () => {
    const tiles = crossTiles({ x: 0, y: 0 }, 3, { height: 10, width: 10 });
    const hasNegative = tiles.some(p => p.x < 0 || p.y < 0);
    expect(hasNegative).toBe(false);
  });
});

describe('squareTiles', () => {
  it('returns a 3×3 grid for size 3', () => {
    const tiles = squareTiles({ x: 5, y: 5 }, 3);
    expect(tiles.length).toBe(9);
    const set = toSet(tiles);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        expect(set.has(`${5 + dx},${5 + dy}`)).toBe(true);
      }
    }
  });

  it('returns a 5×5 grid for size 5', () => {
    const tiles = squareTiles({ x: 5, y: 5 }, 5);
    expect(tiles.length).toBe(25);
  });

  it('clamps to bounds', () => {
    const tiles = squareTiles({ x: 0, y: 0 }, 3, { height: 10, width: 10 });
    const hasNegative = tiles.some(p => p.x < 0 || p.y < 0);
    expect(hasNegative).toBe(false);
  });
});

describe('computeAffectedTiles', () => {
  it('dispatches to singleTile', () => {
    const tiles = computeAffectedTiles({ type: 'single' }, { x: 3, y: 3 });
    expect(tiles).toEqual([{ x: 3, y: 3 }]);
  });

  it('dispatches to radiusTiles', () => {
    const tiles = computeAffectedTiles({ radius: 1, type: 'radius' }, { x: 5, y: 5 });
    expect(tiles.length).toBeGreaterThan(1);
  });

  it('dispatches to crossTiles', () => {
    const tiles = computeAffectedTiles({ arm: 1, type: 'cross' }, { x: 5, y: 5 });
    expect(tiles.length).toBe(5);
  });

  it('dispatches to squareTiles', () => {
    const tiles = computeAffectedTiles({ size: 3, type: 'square' }, { x: 5, y: 5 });
    expect(tiles.length).toBe(9);
  });

  it('dispatches to custom', () => {
    const shape = {
      type: 'custom' as const,
      getTiles: (target: { x: number; y: number }) => [target, { x: target.x + 1, y: target.y }],
    };
    const tiles = computeAffectedTiles(shape, { x: 3, y: 3 });
    expect(tiles.length).toBe(2);
  });

  it('returns empty for cone without origin', () => {
    const tiles = computeAffectedTiles({ angle: 90, length: 3, type: 'cone' }, { x: 5, y: 5 });
    expect(tiles).toEqual([]);
  });

  it('returns empty for line without origin', () => {
    const tiles = computeAffectedTiles({ type: 'line' }, { x: 5, y: 5 });
    expect(tiles).toEqual([]);
  });
});
