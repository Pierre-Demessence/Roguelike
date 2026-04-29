import type { TileId } from '@/types/tile';

import { describe, expect, it } from 'vitest';

import { createTestMap } from '@/test/helpers';

import { findMapPath } from './map-pathfinding';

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
    const path = findMapPath(map, { x: 1, y: 1 }, { x: 15, y: 10 }, { requireExplored: true });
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
      map.setTile(7, y, 'basalt_wall' as TileId);

    expect(findMapPath(map, { x: 3, y: 3 }, { x: 10, y: 3 }, { requireExplored: true })).toBeNull();
  });

  it('finds path through a narrow corridor', () => {
    const map = createTestMap(15, 15);
    // All walls, narrow 1-wide corridor
    for (let y = 0; y < 15; y++) {
      for (let x = 0; x < 15; x++)
        map.setTile(x, y, 'basalt_wall' as TileId);
    }

    // Corridor: (1,1) → (1,10) → (10,10)
    for (let y = 1; y <= 10; y++) map.setTile(1, y, 'flagstone_floor' as TileId);
    for (let x = 1; x <= 10; x++) map.setTile(x, 10, 'flagstone_floor' as TileId);
    markAllExplored(map);

    const path = findMapPath(map, { x: 1, y: 1 }, { x: 10, y: 10 }, { requireExplored: true });
    expect(path).not.toBeNull();
    expect(path!.at(-1)).toEqual({ x: 10, y: 10 });
    expect(path!.every(p => !map.isBlocked(p.x, p.y))).toBe(true);
  });

  it('prefers shorter diagonal path over long cardinal path', () => {
    const map = createTestMap(10, 10);
    markAllExplored(map);
    const path = findMapPath(map, { x: 0, y: 0 }, { x: 5, y: 5 }, { requireExplored: true });
    expect(path).not.toBeNull();
    expect(path!.length).toBe(5);
  });

  it('respects requireExplored gate', () => {
    const map = createTestMap(10, 10);
    // Only row 0 explored
    for (let x = 0; x < 10; x++)
      map.tiles[0][x].explored = true;

    expect(findMapPath(map, { x: 0, y: 0 }, { x: 5, y: 5 }, { requireExplored: true })).toBeNull();
    // Without the gate, the path succeeds (monsters ignore fog)
    expect(findMapPath(map, { x: 0, y: 0 }, { x: 5, y: 5 })).not.toBeNull();
  });
});
