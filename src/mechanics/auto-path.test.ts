import { describe, expect, it } from 'vitest';

import { createTestMap } from '@/test/helpers';
import { TileType } from '@/types/tile';

import { findPath } from './pathfinding';

function markAllExplored(map: ReturnType<typeof createTestMap>): void {
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++)
      map.tiles[y][x].explored = true;
  }
}

describe('auto-path integration scenarios', () => {
  it('produces step-by-step moves that are all adjacent', () => {
    const map = createTestMap(20, 20);
    markAllExplored(map);
    const path = findPath(map, 1, 1, 15, 10);
    expect(path).not.toBeNull();

    let cx = 1;
    let cy = 1;
    for (const step of path!) {
      const dx = Math.abs(step.x - cx);
      const dy = Math.abs(step.y - cy);
      expect(dx).toBeLessThanOrEqual(1);
      expect(dy).toBeLessThanOrEqual(1);
      expect(dx + dy).toBeGreaterThan(0);
      cx = step.x;
      cy = step.y;
    }
    expect(cx).toBe(15);
    expect(cy).toBe(10);
  });

  it('stops short of a wall gap and cannot reach walled-off area', () => {
    const map = createTestMap(15, 15);
    markAllExplored(map);
    // Total wall dividing the map vertically
    for (let y = 0; y < 15; y++)
      map.setTile(7, y, TileType.Wall);

    expect(findPath(map, 3, 3, 10, 3)).toBeNull();
  });

  it('finds path through a narrow corridor', () => {
    const map = createTestMap(15, 15);
    // All walls, narrow 1-wide corridor
    for (let y = 0; y < 15; y++) {
      for (let x = 0; x < 15; x++)
        map.setTile(x, y, TileType.Wall);
    }

    // Corridor: (1,1) → (1,10) → (10,10)
    for (let y = 1; y <= 10; y++) map.setTile(1, y, TileType.Floor);
    for (let x = 1; x <= 10; x++) map.setTile(x, 10, TileType.Floor);
    markAllExplored(map);

    const path = findPath(map, 1, 1, 10, 10);
    expect(path).not.toBeNull();
    expect(path!.at(-1)).toEqual({ x: 10, y: 10 });
    expect(path!.every(p => !map.isBlocked(p.x, p.y))).toBe(true);
  });

  it('prefers shorter diagonal path over long cardinal path', () => {
    const map = createTestMap(10, 10);
    markAllExplored(map);
    const path = findPath(map, 0, 0, 5, 5);
    expect(path).not.toBeNull();
    // Chebyshev optimal distance is 5
    expect(path!.length).toBe(5);
  });
});
