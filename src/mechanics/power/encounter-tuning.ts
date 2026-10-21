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
export const RACE_FRACTION = 0.25;

/**
 * Premium (`P` above the same base type in its baseline material) an item may
 * carry per floor beyond the first: `premiumAllowance(floor) = PREMIUM_PER_FLOOR
 * (floor - 1)`. Floor 1 is plain baseline gear; about one enchantment or a
 * `+1` on floor 3; a high-tier material (about 6 P of premium) on floor 6.
 */
export const PREMIUM_PER_FLOOR = 1.2;

/**
 * Prior share of generated items that are enchanted, and that are enhanced
 * (`+N`), before the fit to the target. Each is split among its options, so
 * adding enchantments or enhancement levels does not change the share.
 */
export const ENCHANT_PRIOR = 0.25;
export const ENHANCE_PRIOR = 0.25;

/**
 * Exponent on the fit score when a piece spends its premium. Rare materials,
 * `+N` and enchantments multiply into small priors, so a plain Lorentzian lets
 * the many low-premium candidates outvote the few that reach a high target and
 * deep gear falls short of its budget. Raising the fit sharpens the pick
 * toward the target without touching the priors.
 */
export const PREMIUM_FIT_SHARPNESS = 3;

/**
 * Weight of an enemy slot staying empty, in the same units as a base type's
 * `spawnWeight`, before its fit to the slot's target `P`.
 */
export const EMPTY_SLOT_WEIGHT = 1;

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

/** Premium an item may carry on `floor`; see `PREMIUM_PER_FLOOR`. */
export function premiumAllowance(floor: number): number {
  return PREMIUM_PER_FLOOR * (Math.max(1, Math.floor(floor)) - 1);
}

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
