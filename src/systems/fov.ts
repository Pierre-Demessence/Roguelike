import type { GameMap } from '@/map/game-map';
import type { System } from '@/types';

import { computeFieldOfView } from '@pierre/ecs/modules/grid-based';

import { FighterDef, PositionDef } from '@/components';
import { computeCombatStats } from '@/mechanics/combat';

/** Recompute field-of-view using recursive shadowcasting across 8 octants. */
export function computeFov(map: GameMap, ox: number, oy: number, radius: number): void {
  map.resetVisibility();
  const visible = computeFieldOfView(map, ox, oy, radius);
  for (const p of visible) {
    map.tiles[p.y][p.x].visible = true;
    map.tiles[p.y][p.x].explored = true;
  }
}

export const fovSystem: System = {
  name: 'FOV',
  reads: [PositionDef, FighterDef],
  runAfter: ['AI'],
  run(ctx) {
    if (!ctx.world.positions.isDirty(ctx.playerId))
      return;
    const pos = ctx.world.positions.get(ctx.playerId)!;
    const stats = computeCombatStats(ctx.world, ctx.playerId);
    computeFov(ctx.map, pos.x, pos.y, stats.fovRadius);
  },
};
