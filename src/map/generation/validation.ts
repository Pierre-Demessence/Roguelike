import type { ValidationProfile } from './theme';
import type { TileId } from '@/types/tile';

import { getTileDef } from '@/types';

const DEFAULTS: Required<ValidationProfile> = {
  blockedBy: [],
  maxDeadEnds: Infinity,
  maxWalkableRatio: 1,
  minBboxHeight: 0,
  minBboxWidth: 0,
  minLoopCount: 0,
  minWalkableRatio: 0,
  requireConnected: true,
  stairsReachable: 'always',
};

export interface ValidationInput {
  profile: ValidationProfile;
  spawn: { x: number; y: number };
  stairs: { x: number; y: number };
  tiles: TileId[][];
}

export function validateGrid(input: ValidationInput): { error: string; code: string } | null {
  const p = { ...DEFAULTS, ...input.profile };
  const { spawn, stairs, tiles } = input;
  const height = tiles.length;
  const width = tiles[0].length;

  if (width < p.minBboxWidth || height < p.minBboxHeight) {
    return {
      code: 'bbox_too_small',
      error: `Bbox ${width}x${height} below minimum ${p.minBboxWidth}x${p.minBboxHeight}`,
    };
  }

  const blockedSet = new Set(p.blockedBy);

  function isWalkable(x: number, y: number): boolean {
    if (x < 0 || x >= width || y < 0 || y >= height)
      return false;
    if (blockedSet.has(tiles[y][x]))
      return false;
    return getTileDef(tiles[y][x]).passable;
  }

  // BFS from spawn over walkable cells
  const visited = new Uint8Array(width * height);
  const queue: { x: number; y: number }[] = [spawn];
  visited[spawn.y * width + spawn.x] = 1;
  const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]];

  while (queue.length > 0) {
    const { x, y } = queue.shift()!;
    for (const [dx, dy] of dirs) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || nx >= width || ny < 0 || ny >= height)
        continue;
      if (visited[ny * width + nx])
        continue;
      if (!isWalkable(nx, ny))
        continue;
      visited[ny * width + nx] = 1;
      queue.push({ x: nx, y: ny });
    }
  }

  // requireConnected: all walkable cells reachable from spawn
  if (p.requireConnected) {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (isWalkable(x, y) && !visited[y * width + x]) {
          return { code: 'not_connected', error: `Walkable cell (${x}, ${y}) is unreachable from spawn.` };
        }
      }
    }
  }

  // stairsReachable: both modes use the same BFS (already run with blockedBy).
  // 'always' runs with blockedBy=[]; 'unlessBlockedBy' adds extra impassable tiles.
  if (p.stairsReachable === 'always' || p.stairsReachable === 'unlessBlockedBy') {
    if (!visited[stairs.y * width + stairs.x]) {
      return { code: 'stairs_unreachable', error: 'Stairs are unreachable from spawn.' };
    }
  }

  // Walkable ratio
  let walkable = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (getTileDef(tiles[y][x]).passable)
        walkable++;
    }
  }
  const ratio = walkable / (width * height);
  if (ratio < p.minWalkableRatio) {
    return { code: 'walkable_ratio_low', error: `Walkable ratio ${ratio.toFixed(3)} < ${p.minWalkableRatio}` };
  }
  if (ratio > p.maxWalkableRatio) {
    return { code: 'walkable_ratio_high', error: `Walkable ratio ${ratio.toFixed(3)} > ${p.maxWalkableRatio}` };
  }

  // Dead ends
  let deadEnds = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!isWalkable(x, y))
        continue;
      let neighbours = 0;
      for (const [dx, dy] of dirs) {
        if (isWalkable(x + dx, y + dy))
          neighbours++;
      }
      if (neighbours <= 1)
        deadEnds++;
    }
  }
  if (deadEnds > p.maxDeadEnds) {
    return { code: 'dead_ends', error: `${deadEnds} dead ends > max ${p.maxDeadEnds}` };
  }

  return null;
}
