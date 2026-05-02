import type { PopulatorReport } from './types';
import type { World } from '@/game/world';
import type { RoleCell } from '@/map/generation/roles';
import type { Theme } from '@/map/generation/theme';

import { defaultLoot } from './default-loot';
import { defaultMonsters } from './default-monsters';
import { createPlacementContext } from './placement-context';
import { prefabStamp } from './prefab-stamp';
import { spiceMonsters } from './spice-monsters';

export interface RunPopulationArgs {
  readonly depth: number;
  readonly height: number;
  readonly roleMap: ReadonlyArray<ReadonlyArray<RoleCell>>;
  readonly seed: number;
  readonly spawn: { readonly x: number; readonly y: number };
  readonly stairs: { readonly x: number; readonly y: number };
  readonly width: number;
  readonly world: World;
}

export interface RunPopulationResult {
  readonly reports: Record<string, PopulatorReport>;
}

/**
 * Run all populators for a theme against a validated floor.
 *
 * Construction contract: called by `runTheme` (Layer 4) after validation
 * succeeds. Builds the PlacementContext once, pre-marks spawn + stairs,
 * then runs populators in fixed order:
 *
 *   1. `default_monsters`       — normal-tier monster placement (density-driven)
 *   2. `default_monster_spice`  — OOD spice monsters at `D(depth + shift)`
 *   3. `default_loot`           — item placement via density
 *   4. `prefab_stamp`           — Vault stamping (V1 stub)
 *
 * If any populator throws, the error propagates — population failures
 * are build-time bugs, not runtime drift.
 */
export function runPopulation(
  theme: Theme,
  args: RunPopulationArgs,
): RunPopulationResult {
  const ctx = createPlacementContext(args);

  const populators = [defaultMonsters, spiceMonsters, defaultLoot, prefabStamp];
  const reports: Record<string, PopulatorReport> = {};

  for (const populator of populators) {
    try {
      reports[populator.id] = populator.run(theme, ctx);
    }
    catch (err) {
      throw new Error(
        `Populator "${populator.id}" failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  return { reports };
}
