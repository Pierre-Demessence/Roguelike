import type { PlacementContext, PopulatorReport } from './types';
import type { Theme } from '@/map/generation/theme';

import { getRace } from '@/content/registry';
import { D as Dfloor } from '@/mechanics/power/difficulty';
import { MONSTER_DENSITY } from '@/mechanics/power/encounter-tuning';
import { getCalibratedD0 } from '@/mechanics/power/entity-p';
import { sizeMonster } from '@/mechanics/power/monster-level';
import { poolForFloor } from '@/mechanics/power/range-gating';

import { buildSpawnPool, candidateCellsFor, spawnOneMonster, weightedPickTemplate } from './monster-spawning';

/**
 * Default monster populator (per-encounter parity model).
 *
 * Replaces the prior resource-attrition `subBudgets`/`spawnEnemiesForFloor`
 * bin-packer with a density-driven flow:
 *
 * 1. `count = floor(density × eligibleCells)` — depth-independent, theme
 *    can override via `theme.monsterDensity`.
 * 2. For each slot: weighted-pick a template from the depth- and
 *    theme-gated pool (`poolForFloor`).
 * 3. The level is solved from `D(depth)` itself, so it does not wobble
 *    with the roll.
 * 4. `equipBudget = (D - racePower) × (1 ± VARIANCE)` — gear fills the
 *    gap between race power and the floor's target, and the jitter lands on
 *    the gear only. Strong race on its band → mostly intrinsic; weak race
 *    on a deeper band → mostly gear.
 *
 * Race expansion (one classless + one-per-class) and the variant→role
 * placement fallback live in `monster-spawning.ts` so the spice pass
 * can reuse them.
 */
export const defaultMonsters = {
  id: 'default_monsters',

  run(theme: Theme, ctx: PlacementContext): PopulatorReport {
    const entries = theme.monsters?.entries;
    if (!entries || entries.length === 0) {
      return { dropped: 0, placed: 0 };
    }

    const spawnPool = buildSpawnPool(entries);
    if (spawnPool.length === 0) {
      return { dropped: 0, placed: 0 };
    }

    const eligibleCells = ctx.roleCellsOf('Floor');
    if (eligibleCells.length === 0) {
      return { dropped: 0, placed: 0 };
    }

    const density = theme.monsterDensity ?? MONSTER_DENSITY;
    const count = Math.max(0, Math.floor(density * eligibleCells.length));
    if (count === 0) {
      return { dropped: 0, placed: 0 };
    }

    const D0 = getCalibratedD0().D_0;
    const Dthis = Dfloor(ctx.depth, D0);

    const gated = poolForFloor(spawnPool, ctx.depth, theme.id);
    if (gated.length === 0) {
      return { diagnostics: { reason: 'no template eligible at this depth/theme' }, dropped: count, placed: 0 };
    }

    let placed = 0;
    let dropped = 0;

    for (let i = 0; i < count; i++) {
      const template = weightedPickTemplate(gated, ctx.rng);
      if (!template) {
        dropped++;
        continue;
      }

      const candidates = candidateCellsFor(ctx, template.placement);
      if (candidates.length === 0) {
        dropped++;
        continue;
      }

      const { equipBudget, level } = sizeMonster(getRace(template.raceId), Dthis, ctx.rng);

      if (spawnOneMonster(ctx, template, equipBudget, candidates, level))
        placed++;
      else
        dropped++;
    }

    return { diagnostics: { count, density, eligibleCells: eligibleCells.length, gatedPoolSize: gated.length }, dropped, placed };
  },
};
