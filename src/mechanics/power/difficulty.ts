import type { GameClass } from '@/types/class';
import type { Race } from '@/types/race';

import { getAllClasses, getAllRaces, getBaseType, getMaterial } from '@/content/registry';
import { isClassAllowed } from '@/types/race';

import { pAttrsDelta, pBaseRace, pBaseTypeMaterial } from './p';

/**
 * Calibration & depth scaling — step 2 of the power-budget plan.
 *
 * Defines:
 * - `D(floor)` — the per-floor difficulty/power budget the generator may spend.
 * - `D_0` — calibration anchor derived from starting-player `P` so floor 1
 *   is anchored to the same `P` axis as every other floor.
 * - `subBudgets(D)` — the 70 % / 20 % / 10 % enemy/loot/hazard split
 *   (see docs/gamedesign/power-budget.md §2.2).
 *
 * Numeric constants here (`ALPHA`, `GROWTH_*`, `BUDGET_SHARES`) are
 * placeholder calibration anchors. Step 6 of the plan tunes them via
 * playtesting; the **shape** of the curve and the calibration mechanism
 * are the load-bearing claims of this file.
 */

/**
 * `D_0 = α · mean(P_starting_player_combos)`. With `α = 1.0`, floor 1 is
 * exactly the average starting player's power — comfortable, not punishing.
 * Smaller `α` (0.8) makes floor 1 slightly easier; larger (1.2) harder.
 */
export const ALPHA = 1.0;

/** Per-floor linear growth coefficient. */
export const GROWTH_LINEAR = 8;

/** Small super-linear bend so late floors scale slightly faster. */
export const GROWTH_SUPERLINEAR_COEFF = 0.4;
export const GROWTH_SUPERLINEAR_EXPONENT = 1.3;

/**
 * Per-floor sub-budget shares. Share-of-1, must sum to 1.
 * Themes can override these (e.g. Trap Gauntlet shifts hazard up),
 * but that's a future concern.
 */
export const BUDGET_SHARES = {
  enemy: 0.7,
  hazard: 0.1,
  loot: 0.2,
} as const;

export interface SubBudgets {
  enemy: number;
  hazard: number;
  loot: number;
}

/**
 * Floor power growth above `D_0`. Linear with a small super-linear bend
 * so late-game scaling is felt without exploding the balance space.
 *
 * `growth(1) === 0` so `D(1) === D_0` exactly.
 */
export function growth(floor: number): number {
  const f = Math.max(1, Math.floor(floor)) - 1;
  if (f === 0)
    return 0;
  return GROWTH_LINEAR * f + GROWTH_SUPERLINEAR_COEFF * f ** GROWTH_SUPERLINEAR_EXPONENT;
}

/** `D(floor) = D_0 + growth(floor)`. */
export function D(floor: number, D0: number): number {
  return D0 + growth(floor);
}

/** Split a floor's total `D` into per-channel sub-budgets. */
export function subBudgets(Dfloor: number): SubBudgets {
  return {
    enemy: Dfloor * BUDGET_SHARES.enemy,
    hazard: Dfloor * BUDGET_SHARES.hazard,
    loot: Dfloor * BUDGET_SHARES.loot,
  };
}

/**
 * Compute `P` for a fresh level-1 character of the given race+class
 * **without spawning any entity**. This is the calibration input for
 * `D_0`.
 *
 * Composition (see power-budget.md §1.4):
 *   P = pBaseRace(race, 1)
 *     + pAttrsDelta(race.baseStats, race)   [== 0 for unmodified starts]
 *     + Σ pBaseTypeMaterial(entry.base, entry.material)  for each startingEquipment entry
 *
 * Class attribute bonuses, if/when added, would land in `pAttrsDelta`'s
 * input; class-specific power (passives, abilities) would land in a
 * future `pClass` term currently stubbed in `pFighter`.
 */
export function pStartingPlayerForCombo(race: Race, gameClass: GameClass): number {
  const level = 1;
  const baseRace = pBaseRace(race, level);
  const attrsDelta = pAttrsDelta(race.baseStats, race);
  let equipmentSum = 0;
  for (const entry of gameClass.startingEquipment) {
    const baseType = getBaseType(entry.baseTypeId);
    const material = getMaterial(entry.materialId);
    equipmentSum += pBaseTypeMaterial(baseType, material);
  }
  return baseRace + attrsDelta + equipmentSum;
}

export interface StartingComboPower {
  classId: string;
  P: number;
  raceId: string;
}

/**
 * Enumerate every playable race × allowed-class combination and compute
 * each one's starting `P`. Used by `calibrateD0` and by the dev overlay
 * to surface starting-balance variance.
 */
export function enumerateStartingCombos(): StartingComboPower[] {
  const result: StartingComboPower[] = [];
  for (const race of getAllRaces()) {
    if (!race.playable)
      continue;
    for (const gameClass of getAllClasses()) {
      if (!isClassAllowed(race, gameClass.id))
        continue;
      result.push({
        classId: gameClass.id,
        P: pStartingPlayerForCombo(race, gameClass),
        raceId: race.id,
      });
    }
  }
  return result;
}

export interface CalibrationResult {
  alpha: number;
  combos: StartingComboPower[];
  D_0: number;
  max: number;
  mean: number;
  min: number;
  /** `(max − min) / mean` — the equipower-at-level-1 diagnostic (gate: ≤ 0.20). */
  spread: number;
}

/**
 * Compute `D_0 = α · mean(P_starting_player_combos)` and surface the
 * per-combo spread so starting-balance regressions are visible.
 *
 * Throws if no combos exist (empty content registry — likely a test
 * fixture missing the `content/loader` import).
 */
export function calibrateD0(alpha: number = ALPHA): CalibrationResult {
  const combos = enumerateStartingCombos();
  if (combos.length === 0) {
    throw new Error('calibrateD0: no playable race+class combos found. Was content/loader imported?');
  }
  let total = 0;
  let min = Infinity;
  let max = -Infinity;
  for (const combo of combos) {
    total += combo.P;
    if (combo.P < min)
      min = combo.P;
    if (combo.P > max)
      max = combo.P;
  }
  const mean = total / combos.length;
  const spread = mean === 0 ? 0 : (max - min) / mean;
  return {
    alpha,
    combos,
    D_0: alpha * mean,
    max,
    mean,
    min,
    spread,
  };
}
