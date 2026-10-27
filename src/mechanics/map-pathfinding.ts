import type { PathNode } from '@pierre/ecs/modules/pathfinding';

import type { Vision } from '@/components';
import type { GameMap } from '@/map/game-map';

import { findPath } from '@pierre/ecs/modules/pathfinding';

export type { PathNode };

export interface FindMapPathOptions {
  /** Fog-of-war gate: when set, only tiles marked explored in this Vision are traversable. */
  fogOfWar?: Vision;
  /** Abort the search past this accumulated cost. Defaults to the map's full chebyshev diameter at diagonal cost. */
  maxCost?: number;
}

/**
 * Roguelike adapter around {@link findPath} (from `@pierre/ecs/modules/pathfinding`).
 *
 * Consumers:
 * - `AutoPathController.request` — passes player Vision in `fogOfWar` so the
 *   route stays inside fog-revealed tiles.
 * - `basicAI` — no `fogOfWar` (monsters are not fog-limited).
 */
export function findMapPath(
  map: GameMap,
  from: PathNode,
  to: PathNode,
  options: FindMapPathOptions = {},
): PathNode[] | null {
  const { fogOfWar, maxCost = map.width * map.height * 3 } = options;

  return findPath({
    from,
    maxCost,
    to,
    traversable: (x, y) => {
      if (!map.isInBounds(x, y))
        return false;
      if (map.isBlocked(x, y))
        return false;
      if (fogOfWar && fogOfWar.explored[y * fogOfWar.width + x] === 0)
        return false;
      return true;
    },
  });
}
