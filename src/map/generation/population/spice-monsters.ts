import type { PlacementContext, PopulatorReport } from './types';
import type { Theme } from '@/map/generation/theme';

import { getRace } from '@/content/registry';
import { D as Dfloor } from '@/mechanics/power/difficulty';
import { jitter, RACE_FRACTION, rollWeightedCount, SPICE_COUNT_WEIGHTS, SPICE_DEPTH_SHIFT } from '@/mechanics/power/encounter-tuning';
import { getCalibratedD0 } from '@/mechanics/power/entity-p';
import { solveMonsterLevel } from '@/mechanics/power/monster-level';
import { poolForFloor } from '@/mechanics/power/range-gating';

import { buildSpawnPool, candidateCellsFor, spawnOneMonster, weightedPickTemplate } from './monster-spawning';

/**
 * Spice-monster populator — the "you turn the corner and there's a *thing*"
 * pass. Spawns a small count (weighted, usually 1) of out-of-depth
 * monsters whose target power is computed at `D(depth + SPICE_DEPTH_SHIFT)`.
 *
 * Why a separate pass (research §2.5):
 * - Predictable count is better game feel than rolling spice as a low-
 *   probability injection into the main pool.
 * - Spice often wants different placement rules later (no spawn-room
 *   adjacency, prefer dead-ends); easier to express as its own pass.
 * - Floor 1 forces 0 spice — the tutorial floor is monotone on purpose.
 *
 * Visual treatment (color tint, name decoration, etc.) is deferred —
 * spice monsters are just stronger right now.
 */
export const spiceMonsters = {
  id: 'default_monster_spice',

  run(theme: Theme, ctx: PlacementContext): PopulatorReport {
    if (ctx.depth <= 1) {
      return { diagnostics: { reason: 'spice forced to 0 on floor 1' }, dropped: 0, placed: 0 };
    }

    const entries = theme.monsters?.entries;
    if (!entries || entries.length === 0) {
      return { dropped: 0, placed: 0 };
    }

    const count = rollWeightedCount(SPICE_COUNT_WEIGHTS, ctx.rng);
    if (count === 0) {
      return { diagnostics: { count: 0 }, dropped: 0, placed: 0 };
    }

    const spawnPool = buildSpawnPool(entries);
    if (spawnPool.length === 0) {
      return { dropped: 0, placed: 0 };
    }

    const eligibleCells = ctx.roleCellsOf('Floor');
    if (eligibleCells.length === 0) {
      return { dropped: 0, placed: 0 };
    }

    const D0 = getCalibratedD0().D_0;
    const shiftedDepth = ctx.depth + SPICE_DEPTH_SHIFT;
    const DthisShifted = Dfloor(shiftedDepth, D0);

    // Gate the pool against the SHIFTED depth so deeper-tier templates
    // become eligible. Theme filter is unchanged.
    const gated = poolForFloor(spawnPool, shiftedDepth, theme.id);
    if (gated.length === 0) {
      return { diagnostics: { count, reason: 'no spice-eligible templates' }, dropped: count, placed: 0 };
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

      const targetP = jitter(DthisShifted, ctx.rng);
      const race = getRace(template.raceId);
      const { actualRaceP, level } = solveMonsterLevel(race, RACE_FRACTION * targetP);
      const equipBudget = Math.max(0, targetP - actualRaceP);

      if (spawnOneMonster(ctx, template, equipBudget, candidates, level))
        placed++;
      else
        dropped++;
    }

    return { diagnostics: { count, gatedPoolSize: gated.length, shiftedDepth }, dropped, placed };
  },
};
