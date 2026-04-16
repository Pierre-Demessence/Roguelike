import type { GameMap } from '@/map/game-map';

export interface PathNode {
  x: number;
  y: number;
}

const DIRS: readonly [number, number][] = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
];

// Diagonal costs more than cardinal so straight corridors stay straight
const CARDINAL_COST = 2;
const DIAGONAL_COST = 3;

function heuristic(ax: number, ay: number, bx: number, by: number): number {
  const dx = Math.abs(ax - bx);
  const dy = Math.abs(ay - by);
  const diag = Math.min(dx, dy);
  const straight = Math.max(dx, dy) - diag;
  return diag * DIAGONAL_COST + straight * CARDINAL_COST;
}

function key(x: number, y: number): number {
  // Maps are bounded by MAP_WIDTH (80) × MAP_HEIGHT (60)
  if (x >= 10000 || y >= 10000)
    throw new Error('Map coordinates exceed key encoding limit');
  return y * 10000 + x;
}

/**
 * A* pathfinding on the tile grid (8-directional, Chebyshev distance).
 * Only considers explored, non-blocked tiles walkable.
 * Entities are NOT treated as obstacles — only walls matter at plan time.
 * Returns ordered waypoints (excluding start, including target), or null if unreachable.
 */
export function findPath(
  map: GameMap,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  maxCost = map.width * map.height * DIAGONAL_COST,
): PathNode[] | null {
  if (!map.isInBounds(toX, toY) || map.isBlocked(toX, toY))
    return null;
  if (!map.tiles[toY][toX].explored)
    return null;
  if (fromX === toX && fromY === toY)
    return [];

  const open: { x: number; y: number; g: number; f: number }[] = [];
  const gScore = new Map<number, number>();
  const cameFrom = new Map<number, number>();

  const startKey = key(fromX, fromY);
  gScore.set(startKey, 0);
  open.push({ f: heuristic(fromX, fromY, toX, toY), g: 0, x: fromX, y: fromY });

  while (open.length > 0) {
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].f < open[bestIdx].f)
        bestIdx = i;
    }
    const current = open[bestIdx];
    open[bestIdx] = open.at(-1)!;
    open.pop();

    if (current.x === toX && current.y === toY) {
      const path: PathNode[] = [];
      let k = key(current.x, current.y);
      while (k !== startKey) {
        const px = k % 10000;
        const py = Math.floor(k / 10000);
        path.push({ x: px, y: py });
        k = cameFrom.get(k)!;
      }
      path.reverse();
      return path;
    }

    const currentKey = key(current.x, current.y);

    for (const [dx, dy] of DIRS) {
      const nx = current.x + dx;
      const ny = current.y + dy;

      if (!map.isInBounds(nx, ny) || map.isBlocked(nx, ny))
        continue;
      if (!map.tiles[ny][nx].explored)
        continue;

      const ng = current.g + (dx !== 0 && dy !== 0 ? DIAGONAL_COST : CARDINAL_COST);
      if (ng > maxCost)
        continue;

      const nk = key(nx, ny);
      const prev = gScore.get(nk);
      if (prev !== undefined && ng >= prev)
        continue;

      gScore.set(nk, ng);
      cameFrom.set(nk, currentKey);
      open.push({ f: ng + heuristic(nx, ny, toX, toY), g: ng, x: nx, y: ny });
    }
  }

  return null;
}
