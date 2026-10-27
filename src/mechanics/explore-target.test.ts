import type { PathNode } from './map-pathfinding';
import type { Vision } from '@/components';
import type { GameMap } from '@/map/game-map';
import type { TileId } from '@/types/tile';

import { describe, expect, it } from 'vitest';

import { makeVision, visionIndex } from '@/components/vision';
import { createTestMap } from '@/test/helpers';

import { findExploreTarget } from './explore-target';
import { findMapPath } from './map-pathfinding';

const FLOOR = 'flagstone_floor' as TileId;
const WALL = 'basalt_wall' as TileId;
const LAVA = 'lava' as TileId;
const CHASM = 'chasm' as TileId;

const NO_SKIP: ReadonlySet<number> = new Set();

function wallMap(width: number, height: number): GameMap {
  const map = createTestMap(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++)
      map.setTile(x, y, WALL);
  }
  return map;
}

/** Marks every in-bounds cell of the rectangle explored. */
function explore(vision: Vision, x1: number, y1: number, x2: number, y2: number): void {
  for (let y = y1; y <= y2; y++) {
    for (let x = x1; x <= x2; x++)
      vision.explored[visionIndex(vision.width, x, y)] = 1;
  }
}

function find(
  map: GameMap,
  vision: Vision,
  start: PathNode,
  extra: { itemPositions?: PathNode[]; lastDirection?: PathNode | null; skipFrontiers?: ReadonlySet<number> } = {},
) {
  return findExploreTarget({
    itemPositions: extra.itemPositions ?? [],
    lastDirection: extra.lastDirection ?? null,
    map,
    skipFrontiers: extra.skipFrontiers ?? NO_SKIP,
    start,
    vision,
  });
}

describe('findExploreTarget', () => {
  it('walks a corridor to its explored far end', () => {
    const map = wallMap(20, 7);
    for (let x = 1; x <= 12; x++)
      map.setTile(x, 3, FLOOR);
    const vision = makeVision(map.width, map.height);
    explore(vision, 0, 2, 12, 4);

    const result = find(map, vision, { x: 1, y: 3 });
    expect(result).not.toBeNull();
    expect(result!.kind).toBe('frontier');
    expect(result!.target).toEqual({ x: 12, y: 3 });
    expect(result!.path).toHaveLength(11);
    expect(result!.path.at(-1)).toEqual({ x: 12, y: 3 });
  });

  it('picks the nearest frontier', () => {
    const map = createTestMap(30, 5);
    const vision = makeVision(map.width, map.height);
    explore(vision, 5, 0, 24, 4);

    // Frontiers are at x=5 (west edge) and x=24 (east edge); start is nearer the west one.
    const result = find(map, vision, { x: 8, y: 2 });
    expect(result!.target.x).toBe(5);
  });

  it('is deterministic and breaks ties by direction, then y, then x', () => {
    const map = createTestMap(21, 21);
    const vision = makeVision(map.width, map.height);
    explore(vision, 5, 5, 15, 15);
    const start = { x: 10, y: 10 };

    const east = find(map, vision, start, { lastDirection: { x: 1, y: 0 } });
    expect(east!.path[0].x).toBeGreaterThan(start.x);
    const west = find(map, vision, start, { lastDirection: { x: -1, y: 0 } });
    expect(west!.path[0].x).toBeLessThan(start.x);

    // Without a direction the lowest y, then lowest x wins among equals.
    const none = find(map, vision, start);
    expect(none).toEqual(find(map, vision, start));
    // Four edge midpoints tie on cost; the lowest y wins.
    expect(none!.target).toEqual({ x: 10, y: 5 });
  });

  it('never routes through unexplored tiles', () => {
    const map = createTestMap(20, 5);
    const vision = makeVision(map.width, map.height);
    explore(vision, 0, 0, 4, 4);
    explore(vision, 8, 0, 12, 4);

    const result = find(map, vision, { x: 2, y: 2 });
    expect(result).not.toBeNull();
    for (const p of result!.path)
      expect(p.x).toBeLessThanOrEqual(4);
  });

  it('never routes through or targets a damaging tile', () => {
    const map = wallMap(12, 7);
    for (let x = 1; x <= 10; x++)
      map.setTile(x, 3, FLOOR);
    map.setTile(5, 3, LAVA);
    const vision = makeVision(map.width, map.height);
    explore(vision, 1, 2, 10, 4);

    // The lava tile cuts the corridor in two: the east end (a frontier) is cut off.
    const result = find(map, vision, { x: 3, y: 3 });
    expect(result).not.toBeNull();
    expect(result!.target).toEqual({ x: 1, y: 3 });
    expect(result!.path.some(p => p.x === 5 && p.y === 3)).toBe(false);
    expect(find(map, vision, { x: 8, y: 3 })!.target).toEqual({ x: 10, y: 3 });
  });

  it('returns null when the only frontiers are cut off by wall, chasm or lava', () => {
    for (const barrier of [WALL, CHASM, LAVA]) {
      const map = createTestMap(15, 5);
      for (let y = 0; y < 5; y++)
        map.setTile(7, y, barrier);
      const vision = makeVision(map.width, map.height);
      // The west side is fully explored and touches the map edge; the only frontier is east of the barrier.
      explore(vision, 0, 0, 10, 4);
      const result = find(map, vision, { x: 2, y: 2 });
      expect(result, String(barrier)).toBeNull();
    }
  });

  it('returns null on a fully explored closed map', () => {
    const map = createTestMap(10, 10);
    const vision = makeVision(map.width, map.height);
    vision.explored.fill(1);
    expect(find(map, vision, { x: 3, y: 3 })).toBeNull();
  });

  it('honours the skip set', () => {
    const map = createTestMap(30, 5);
    const vision = makeVision(map.width, map.height);
    explore(vision, 5, 0, 24, 4);
    const start = { x: 8, y: 2 };

    const first = find(map, vision, start);
    expect(first!.target.x).toBe(5);

    const skip = new Set<number>();
    for (let y = 0; y < 5; y++)
      skip.add(visionIndex(vision.width, 5, y));
    const second = find(map, vision, start, { skipFrontiers: skip });
    expect(second!.target.x).toBe(24);
  });

  it('never targets the start tile as a frontier', () => {
    const map = createTestMap(10, 3);
    const vision = makeVision(map.width, map.height);
    explore(vision, 0, 0, 0, 2);
    // Only column 0 is explored; every tile there borders unexplored column 1.
    const result = find(map, vision, { x: 0, y: 1 });
    expect(result).not.toBeNull();
    expect(result!.target).not.toEqual({ x: 0, y: 1 });
  });

  it('prefers an item over a nearer frontier', () => {
    const map = createTestMap(30, 5);
    const vision = makeVision(map.width, map.height);
    explore(vision, 5, 0, 24, 4);
    const start = { x: 8, y: 2 };

    const result = find(map, vision, start, { itemPositions: [{ x: 22, y: 2 }] });
    expect(result!.kind).toBe('item');
    expect(result!.target).toEqual({ x: 22, y: 2 });
  });

  it('picks the nearest of several items', () => {
    const map = createTestMap(30, 5);
    const vision = makeVision(map.width, map.height);
    explore(vision, 5, 0, 24, 4);

    const result = find(map, vision, { x: 8, y: 2 }, { itemPositions: [{ x: 22, y: 2 }, { x: 12, y: 2 }] });
    expect(result!.target).toEqual({ x: 12, y: 2 });
  });

  it('ignores items on unreachable tiles and falls back to a frontier', () => {
    const map = createTestMap(30, 5);
    map.setTile(15, 2, LAVA);
    const vision = makeVision(map.width, map.height);
    explore(vision, 5, 0, 24, 4);

    const result = find(map, vision, { x: 8, y: 2 }, { itemPositions: [{ x: 15, y: 2 }, { x: 40, y: 2 }] });
    expect(result!.kind).toBe('frontier');
  });

  it('returns an empty path for an item on the start tile', () => {
    const map = createTestMap(10, 10);
    const vision = makeVision(map.width, map.height);
    vision.explored.fill(1);
    const result = find(map, vision, { x: 4, y: 4 }, { itemPositions: [{ x: 4, y: 4 }] });
    expect(result).toEqual({ kind: 'item', path: [], target: { x: 4, y: 4 } });
  });

  it('returns a path shaped like findMapPath: adjacent steps, no start, ends on the target, same length', () => {
    const map = createTestMap(25, 15);
    const vision = makeVision(map.width, map.height);
    explore(vision, 0, 0, 20, 14);
    const start = { x: 2, y: 2 };

    const result = find(map, vision, start, { itemPositions: [{ x: 17, y: 9 }] });
    expect(result!.path.at(-1)).toEqual({ x: 17, y: 9 });
    expect(result!.path[0]).not.toEqual(start);

    let prev = start;
    for (const step of result!.path) {
      expect(Math.max(Math.abs(step.x - prev.x), Math.abs(step.y - prev.y))).toBe(1);
      prev = step;
    }

    const reference = findMapPath(map, start, { x: 17, y: 9 }, { fogOfWar: vision });
    expect(result!.path).toHaveLength(reference!.length);
  });

  it('terminates when a reached frontier never reveals its neighbour (skip set empties the frontier set)', () => {
    const map = createTestMap(10, 5);
    const vision = makeVision(map.width, map.height);
    explore(vision, 0, 0, 5, 4);
    const skip = new Set<number>();
    let steps = 0;
    for (;;) {
      const result = find(map, vision, { x: 0, y: 2 }, { skipFrontiers: skip });
      if (!result)
        break;
      skip.add(visionIndex(vision.width, result.target.x, result.target.y));
      steps++;
      expect(steps).toBeLessThan(100);
    }
    expect(steps).toBeGreaterThan(0);
  });
});
