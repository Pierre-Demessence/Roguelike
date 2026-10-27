import type { Vision } from '@/components';
import type { GameMap } from '@/map/game-map';
import type { PathNode } from '@/mechanics/map-pathfinding';

import { isCellExplored, visionIndex } from '@/components/vision';
import { getTileDef } from '@/types';

export type ExploreTargetKind = 'frontier' | 'item';

export interface ExploreTarget {
  kind: ExploreTargetKind;
  /** Waypoints excluding the start and including the target, like `findMapPath`. Empty when the target is the start tile. */
  path: PathNode[];
  target: PathNode;
}

export interface FindExploreTargetInput {
  /** Ground positions worth walking to. They win over any frontier, however far. */
  itemPositions: readonly PathNode[];
  /** Last step the player walked; breaks ties between equally near targets in favour of going on straight. */
  lastDirection: PathNode | null;
  map: GameMap;
  /** Frontier tiles already visited without revealing anything, as `visionIndex` values; never chosen again. */
  skipFrontiers: ReadonlySet<number>;
  start: PathNode;
  vision: Vision;
}

// Same edge costs as the engine's `findPath`, so "nearest" matches how routes are walked.
const CARDINAL_COST = 2;
const DIAGONAL_COST = 3;

const DIRS: readonly PathNode[] = [
  { x: -1, y: -1 },
  { x: 0, y: -1 },
  { x: 1, y: -1 },
  { x: -1, y: 0 },
  { x: 1, y: 0 },
  { x: -1, y: 1 },
  { x: 0, y: 1 },
  { x: 1, y: 1 },
];

const UNREACHED = -1;
const NO_PARENT = -1;

function isDamagingOnEnter(map: GameMap, x: number, y: number): boolean {
  const onEnter = getTileDef(map.tiles[y][x].tileId).onEnter;
  if (onEnter === undefined)
    return false;
  return (typeof onEnter === 'string' ? onEnter : onEnter.effect) === 'damage';
}

function isWalkable(map: GameMap, vision: Vision, x: number, y: number): boolean {
  return map.isInBounds(x, y)
    && !map.isBlocked(x, y)
    && isCellExplored(vision, x, y)
    && !isDamagingOnEnter(map, x, y);
}

/** A tile with an in-bounds 8-neighbour the player has not seen yet. */
export function isFrontier(map: GameMap, vision: Vision, x: number, y: number): boolean {
  for (const d of DIRS) {
    const nx = x + d.x;
    const ny = y + d.y;
    if (map.isInBounds(nx, ny) && !isCellExplored(vision, nx, ny))
      return true;
  }
  return false;
}

/**
 * Find where auto-explore should walk next: the nearest reachable item position,
 * else the nearest reachable frontier (a walkable tile next to an unexplored one).
 *
 * One Dijkstra pass from the start over in-bounds, passable, explored tiles that
 * do not damage on entry. Entities are ignored, as in `findMapPath`; each step
 * re-validates at runtime. Equal-cost candidates are ordered by how well the
 * first step continues `lastDirection`, then lowest `y`, then lowest `x`, so the
 * result is deterministic. Returns `null` when nothing is reachable.
 */
export function findExploreTarget(input: FindExploreTargetInput): ExploreTarget | null {
  const { itemPositions, lastDirection, map, skipFrontiers, start, vision } = input;
  if (!map.isInBounds(start.x, start.y))
    return null;

  const { width } = map;
  const size = width * map.height;
  const startIdx = start.y * width + start.x;
  const dist = new Int32Array(size).fill(UNREACHED);
  const parent = new Int32Array(size).fill(NO_PARENT);
  // Costs are small integers, so a bucket queue indexed by cost replaces a heap.
  const buckets: number[][] = [[startIdx]];
  dist[startIdx] = 0;

  const itemIdxs = new Set<number>();
  for (const p of itemPositions) {
    if (map.isInBounds(p.x, p.y))
      itemIdxs.add(p.y * width + p.x);
  }

  const items: number[] = [];
  const frontiers: number[] = [];

  for (let cost = 0; cost < buckets.length; cost++) {
    const bucket = buckets[cost];
    if (!bucket)
      continue;
    for (const idx of bucket) {
      if (dist[idx] !== cost)
        continue; // stale entry: reached cheaper after being queued
      const x = idx % width;
      const y = Math.floor(idx / width);

      if (itemIdxs.has(idx)) {
        items.push(idx);
      }
      else if (idx !== startIdx
        && !skipFrontiers.has(visionIndex(vision.width, x, y))
        && isFrontier(map, vision, x, y)) {
        frontiers.push(idx);
      }

      for (const d of DIRS) {
        const nx = x + d.x;
        const ny = y + d.y;
        if (!isWalkable(map, vision, nx, ny))
          continue;
        const nIdx = ny * width + nx;
        const nCost = cost + (d.x !== 0 && d.y !== 0 ? DIAGONAL_COST : CARDINAL_COST);
        if (dist[nIdx] !== UNREACHED && dist[nIdx] <= nCost)
          continue;
        dist[nIdx] = nCost;
        parent[nIdx] = idx;
        (buckets[nCost] ??= []).push(nIdx);
      }
    }
  }

  function pathTo(idx: number): PathNode[] {
    const path: PathNode[] = [];
    for (let i = idx; i !== startIdx; i = parent[i])
      path.push({ x: i % width, y: Math.floor(i / width) });
    return path.reverse();
  }

  function pick(candidates: number[]): { idx: number; path: PathNode[] } | null {
    let best: { dot: number; idx: number; path: PathNode[] } | null = null;
    let bestCost = Infinity;
    for (const idx of candidates) {
      if (dist[idx] > bestCost)
        continue;
      const path = pathTo(idx);
      const first = path[0] ?? start;
      const dot = lastDirection
        ? (first.x - start.x) * lastDirection.x + (first.y - start.y) * lastDirection.y
        : 0;
      const better = best === null
        || dist[idx] < bestCost
        || dot > best.dot
        || (dot === best.dot && (idx < best.idx));
      if (better) {
        best = { dot, idx, path };
        bestCost = dist[idx];
      }
    }
    return best;
  }

  const chosenItem = pick(items);
  if (chosenItem) {
    return {
      kind: 'item',
      path: chosenItem.path,
      target: { x: chosenItem.idx % width, y: Math.floor(chosenItem.idx / width) },
    };
  }
  const chosenFrontier = pick(frontiers);
  if (chosenFrontier) {
    return {
      kind: 'frontier',
      path: chosenFrontier.path,
      target: { x: chosenFrontier.idx % width, y: Math.floor(chosenFrontier.idx / width) },
    };
  }
  return null;
}
