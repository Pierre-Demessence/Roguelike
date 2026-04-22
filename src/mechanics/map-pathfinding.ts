import type { PathNode } from '@pierre/ecs/modules/pathfinding';

import type { GameMap } from '@/map/game-map';

import { findPath } from '@pierre/ecs/modules/pathfinding';

export type { PathNode };

export interface FindMapPathOptions {
  /** Abort the search past this accumulated cost. Defaults to the map's full chebyshev diameter at diagonal cost. */
  maxCost?: number;
  /** When true, only tiles marked `explored` are traversable (fog-of-war gate). Defaults to `false`. */
  requireExplored?: boolean;
}

/**
 * Roguelike adapter around {@link findPath} (from `@pierre/ecs/modules/pathfinding`).
 *
 * Consumers:
 * - `Game.requestAutoPath` — `requireExplored: true` (player can only
 *   route through fog-revealed tiles).
 * - `basicAI` — `requireExplored: false` (monsters are not fog-limited).
 */
export function findMapPath(
  map: GameMap,
  from: PathNode,
  to: PathNode,
  options: FindMapPathOptions = {},
): PathNode[] | null {
  const { maxCost = map.width * map.height * 3, requireExplored = false } = options;

  return findPath({
    from,
    maxCost,
    to,
    traversable: (x, y) => {
      if (!map.isInBounds(x, y))
        return false;
      if (map.isBlocked(x, y))
        return false;
      if (requireExplored && !map.tiles[y][x].explored)
        return false;
      return true;
    },
  });
}
