import type { GameMap } from '@/map/game-map';
import type { System } from '@/types';

import { FighterDef, PositionDef } from '@/components';
import { computeCombatStats } from '@/mechanics/combat';

// Recursive shadowcasting FOV — 8 octant multipliers
// Ref: http://www.roguebasin.com/index.php/FOV_using_recursive_shadowcasting
const MULT = [
  [1, 0, 0, -1, -1, 0, 0, 1],
  [0, 1, -1, 0, 0, -1, 1, 0],
  [0, 1, 1, 0, 0, -1, -1, 0],
  [1, 0, 0, 1, -1, 0, 0, -1],
];

/** Recompute field-of-view using recursive shadowcasting across 8 octants. */
export function computeFov(map: GameMap, ox: number, oy: number, radius: number): void {
  map.resetVisibility();
  map.tiles[oy][ox].visible = true;
  map.tiles[oy][ox].explored = true;

  for (let octant = 0; octant < 8; octant++) {
    castLight(map, ox, oy, radius, 1, 1.0, 0.0, octant);
  }
}

function castLight(
  map: GameMap,
  cx: number,
  cy: number,
  radius: number,
  row: number,
  startSlope: number,
  endSlope: number,
  octant: number,
): void {
  if (startSlope < endSlope)
    return;

  let nextStart = startSlope;

  for (let j = row; j <= radius; j++) {
    let blocked = false;

    for (let dx = -j; dx <= 0; dx++) {
      const dy = -j;
      const mx = cx + dx * MULT[0][octant] + dy * MULT[1][octant];
      const my = cy + dx * MULT[2][octant] + dy * MULT[3][octant];

      const leftSlope = (dx - 0.5) / (dy + 0.5);
      const rightSlope = (dx + 0.5) / (dy - 0.5);

      if (rightSlope > startSlope)
        continue;
      if (leftSlope < endSlope)
        break;

      if (dx * dx + dy * dy <= radius * radius && map.isInBounds(mx, my)) {
        map.tiles[my][mx].visible = true;
        map.tiles[my][mx].explored = true;
      }

      if (blocked) {
        if (map.isInBounds(mx, my) && map.blocksSight(mx, my)) {
          nextStart = rightSlope;
          continue;
        }
        else {
          blocked = false;
          startSlope = nextStart;
        }
      }
      else if (map.isInBounds(mx, my) && map.blocksSight(mx, my) && j < radius) {
        blocked = true;
        castLight(map, cx, cy, radius, j + 1, startSlope, leftSlope, octant);
        nextStart = rightSlope;
      }
    }

    if (blocked)
      break;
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
