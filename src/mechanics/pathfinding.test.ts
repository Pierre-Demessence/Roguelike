import { describe, expect, it } from 'vitest';

import { createTestMap } from '@/test/helpers';
import { TileType } from '@/types/tile';

import { findPath } from './pathfinding';

describe('findPath', () => {
  it('returns empty array when start equals goal', () => {
    const map = createTestMap(10, 10);
    markAllExplored(map);
    expect(findPath(map, 5, 5, 5, 5)).toEqual([]);
  });

  it('finds a straight horizontal path', () => {
    const map = createTestMap(10, 10);
    markAllExplored(map);
    const path = findPath(map, 0, 0, 3, 0);
    expect(path).not.toBeNull();
    expect(path!.length).toBe(3);
    expect(path).toEqual([{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 }]);
  });

  it('prefers straight cardinal paths over diagonal zigzags', () => {
    const map = createTestMap(10, 10);
    markAllExplored(map);
    const path = findPath(map, 2, 5, 7, 5);
    expect(path).not.toBeNull();
    // Every step should stay on y=5
    for (const node of path!)
      expect(node.y).toBe(5);
  });

  it('prefers straight vertical paths over diagonal zigzags', () => {
    const map = createTestMap(10, 10);
    markAllExplored(map);
    const path = findPath(map, 5, 2, 5, 7);
    expect(path).not.toBeNull();
    for (const node of path!)
      expect(node.x).toBe(5);
  });

  it('finds a diagonal path in open space', () => {
    const map = createTestMap(10, 10);
    markAllExplored(map);
    const path = findPath(map, 0, 0, 3, 3);
    expect(path).not.toBeNull();
    // Chebyshev: 3 steps diagonally
    expect(path!.length).toBe(3);
    expect(path!.at(-1)).toEqual({ x: 3, y: 3 });
  });

  it('uses a mix of diagonal and cardinal steps when optimal', () => {
    const map = createTestMap(10, 10);
    markAllExplored(map);
    const path = findPath(map, 0, 0, 3, 4);
    expect(path).not.toBeNull();
    expect(path!.length).toBe(4);
    expect(path!.at(-1)).toEqual({ x: 3, y: 4 });
  });

  it('navigates around a wall', () => {
    const map = createTestMap(10, 10);
    markAllExplored(map);
    // Vertical wall from (3,0) to (3,4)
    for (let y = 0; y <= 4; y++)
      map.setTile(3, y, TileType.Wall);

    const path = findPath(map, 1, 2, 5, 2);
    expect(path).not.toBeNull();
    // Must go around the wall bottom
    expect(path!.every(p => !map.isBlocked(p.x, p.y))).toBe(true);
    expect(path!.at(-1)).toEqual({ x: 5, y: 2 });
  });

  it('returns null for unreachable target', () => {
    const map = createTestMap(10, 10);
    markAllExplored(map);
    // Surround target with walls
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        if (dx === 0 && dy === 0)
          continue;
        map.setTile(5 + dx, 5 + dy, TileType.Wall);
      }
    }
    expect(findPath(map, 0, 0, 5, 5)).toBeNull();
  });

  it('returns null for wall target', () => {
    const map = createTestMap(10, 10);
    markAllExplored(map);
    map.setTile(5, 5, TileType.Wall);
    expect(findPath(map, 0, 0, 5, 5)).toBeNull();
  });

  it('returns null for out-of-bounds target', () => {
    const map = createTestMap(10, 10);
    expect(findPath(map, 0, 0, 15, 15)).toBeNull();
  });

  it('does not path through unexplored tiles', () => {
    const map = createTestMap(10, 10);
    // Only explore a narrow corridor
    for (let x = 0; x < 10; x++) {
      map.tiles[0][x].explored = true;
    }
    map.tiles[2][0].explored = true;
    map.tiles[2][9].explored = true;

    // Can path along row 0
    const direct = findPath(map, 0, 0, 9, 0);
    expect(direct).not.toBeNull();

    // Cannot reach row 5 (unexplored)
    expect(findPath(map, 0, 0, 5, 5)).toBeNull();
  });

  it('respects maxCost limit', () => {
    const map = createTestMap(20, 20);
    markAllExplored(map);
    // With cardinal cost 2, a 15-step path costs ~30; maxCost of 10 blocks it
    expect(findPath(map, 0, 0, 15, 15, 10)).toBeNull();
  });

  it('finds path through L-shaped corridor', () => {
    const map = createTestMap(10, 10);
    // Fill with walls, carve an L corridor
    for (let y = 0; y < 10; y++) {
      for (let x = 0; x < 10; x++)
        map.setTile(x, y, TileType.Wall);
    }

    // Horizontal leg y=1, x=1..5
    for (let x = 1; x <= 5; x++) map.setTile(x, 1, TileType.Floor);
    // Vertical leg x=5, y=1..5
    for (let y = 1; y <= 5; y++) map.setTile(5, y, TileType.Floor);

    markAllExplored(map);
    const path = findPath(map, 1, 1, 5, 5);
    expect(path).not.toBeNull();
    expect(path!.every(p => !map.isBlocked(p.x, p.y))).toBe(true);
    expect(path!.at(-1)).toEqual({ x: 5, y: 5 });
  });
});

function markAllExplored(map: ReturnType<typeof createTestMap>): void {
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++)
      map.tiles[y][x].explored = true;
  }
}
