import type { Query } from '@pierre/ecs/query';

import type { EntityId, Position, Vision } from '@/components';
import type { World } from '@/game/world';
import type { GameMap } from '@/map/game-map';
import type { System } from '@/types';

import { computeFieldOfView } from '@pierre/ecs/modules/grid-based';

import { FighterDef, PositionDef, VisionDef } from '@/components';
import { computeCombatStats } from '@/mechanics/combat';

/**
 * Recompute FOV for one perceiver and write the result into its Vision
 * component. Reallocates `visible`/`explored` when the map dimensions
 * don't match the cached ones (level transition).
 */
export function recomputePerceiverVision(
  vision: Vision,
  map: GameMap,
  ox: number,
  oy: number,
  range: number,
): void {
  const length = map.width * map.height;
  if (vision.width !== map.width || vision.height !== map.height) {
    vision.width = map.width;
    vision.height = map.height;
    vision.visible = new Uint8Array(length);
    vision.explored = new Uint8Array(length);
  }
  else {
    vision.visible.fill(0);
  }

  const visibleCells = computeFieldOfView(map, ox, oy, range);
  for (const p of visibleCells) {
    const idx = p.y * map.width + p.x;
    vision.visible[idx] = 1;
    vision.explored[idx] = 1;
  }

  vision.range = range;
  vision.dirty = false;
}

/**
 * Per-world query reporting entities whose position changed since the previous
 * FOV pass. Change windows live in the query, so it is built once per world
 * and iterated every pass; a new world's first pass reports every position.
 */
const movedQueries = new WeakMap<World, Query<[Position]>>();

function movedSinceLastPass(world: World): Set<EntityId> {
  let query = movedQueries.get(world);
  if (!query) {
    query = world.query(PositionDef).changed(world.positions);
    movedQueries.set(world, query);
  }
  const moved = new Set<EntityId>();
  for (const [id] of query)
    moved.add(id);
  return moved;
}

export const fovSystem: System = {
  name: 'FOV',
  reads: [PositionDef, FighterDef, VisionDef],
  runAfter: ['PlayerAction'],
  writes: [VisionDef],
  run(ctx) {
    const moved = movedSinceLastPass(ctx.world);
    for (const [id, pos, vision] of ctx.world.query(PositionDef, VisionDef)) {
      const range = ctx.world.fighters.has(id)
        ? computeCombatStats(ctx.world, id).fovRadius
        : vision.range;

      const dimsChanged = vision.width !== ctx.map.width || vision.height !== ctx.map.height;
      const positionChanged = moved.has(id);
      const rangeChanged = vision.range !== range;

      if (!dimsChanged && !positionChanged && !rangeChanged && !vision.dirty)
        continue;

      recomputePerceiverVision(vision, ctx.map, pos.x, pos.y, range);
    }
  },
};
