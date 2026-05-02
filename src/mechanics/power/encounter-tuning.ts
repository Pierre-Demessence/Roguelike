/**
 * Encounter-parity tuning constants.
 *
 * Centralises the dials for the per-encounter parity power budget
 * (see docs/gamedesign/research/encounter-power-budget.md).
 *
 * Themes can override these via `theme.monsterDensity`, `theme.lootDensity`.
 * The other constants are global; tweak them here and re-run the suite.
 */

/**
 * Monsters per eligible floor cell. Constant across depth — depth scales
 * individual power, not crowd size. Default `0.012` ≈ 24 monsters on a
 * 60×80 floor with ~2000 walkable cells.
 */
export const MONSTER_DENSITY = 0.012;

/**
 * Loot drops per eligible floor cell. Lower than monster density because
 * monsters already carry equipment that drops on death. Default `0.006`
 * ≈ 12 drops on a 60×80 floor.
 */
export const LOOT_DENSITY = 0.006;

/**
 * Loot lags enemy power so found gear feels like an upgrade rather than
 * a side-grade. `lootTargetP = T × LOOT_FACTOR`. Range `(0, 1]`.
 */
export const LOOT_FACTOR = 0.85;

/**
 * Global ±jitter applied to every entity roll. `targetP = T × (1 + uniform(-V, +V))`.
 * Variance = 0 → monotone floor. Variance = 1 → chaos. Default `0.25`.
 */
export const VARIANCE = 0.25;

/**
 * Spice (out-of-depth) monsters use `T(depth + SPICE_DEPTH_SHIFT)` so
 * deeper-tier templates and richer equipment become eligible. Default
 * `+3` floors.
 */
export const SPICE_DEPTH_SHIFT = 3;

/**
 * Weighted distribution for spice monster count per floor. Indices map
 * to count: `[P(0), P(1), P(2), P(3)]`. Floor 1 forces 0 regardless.
 *
 * Default: `[0.10, 0.50, 0.30, 0.10]` — usually 1 spice, occasionally 0
 * or 2, rarely 3.
 */
export const SPICE_COUNT_WEIGHTS: readonly number[] = [0.10, 0.50, 0.30, 0.10];

/**
 * Fraction of a monster's targetP allocated to its intrinsic race power
 * (level-scaled HP/MP/regen). The remainder is absorbed by equipment.
 *
 * Lower → gear-heavier mobs (low-level glass cannons in good armor).
 * Higher → stat-heavier mobs (high-level walls in starter gear).
 * Default `0.5`.
 */
export const RACE_FRACTION = 0.5;

/**
 * Hard ceiling on derived monster level. Prevents pathological depths
 * (or future cheese D-curves) from producing unbounded levels. Default
 * `100`.
 */
export const MAX_MONSTER_LVL = 100;

/**
 * Below this growth-per-level (in P units), a race is treated as
 * zero-growth — `solveMonsterLevel` returns `level = 1` and the full
 * race share folds into the equipment budget. Default `0.01`.
 */
export const GROWTH_EPSILON = 0.01;

/**
 * Apply ±VARIANCE jitter to a target value.
 */
export function jitter(target: number, rng: () => number, variance = VARIANCE): number {
  const r = rng() * 2 - 1;
  return target * (1 + r * variance);
}

/**
 * Roll a count from a weighted distribution. `weights[i]` is the
 * probability of returning `i`. Weights are normalised internally;
 * they don't need to sum to 1.
 */
export function rollWeightedCount(weights: readonly number[], rng: () => number): number {
  let total = 0;
  for (const w of weights) total += w;
  if (total <= 0)
    return 0;
  let r = rng() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r < 0)
      return i;
  }
  return weights.length - 1;
}
