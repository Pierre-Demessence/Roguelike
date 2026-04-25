import type { Gated } from './range-gating';

import { poolForFloor, resolvedWeight } from './range-gating';

/**
 * Enemy spawn bin-packer — step 5a.
 *
 * Pure function. Picks a multiset of templates whose total spend
 * (base `P` + per-entity equipment slice) ≈ `enemyBudget`, drawn
 * from the depth- and theme-gated pool. Honors:
 *
 * - `spawnWeight` on each template (via `resolvedWeight`).
 * - The §5.2 per-entity cap `cost ≤ kHard * playerBand`, unless
 *   the template carries `eliteOrBoss: true`.
 * - The ±15 % overshoot tolerance from §4.1: a candidate is only
 *   excluded if its cost would push the total past
 *   `enemyBudget * (1 + maxOvershoot)`.
 *
 * Fit-weighted: the picker prefers templates whose cost is close
 * to `min(remaining, kHard * playerBand)` — i.e. the largest legal
 * spend right now — using the same Lorentzian fit as item-gen.
 *
 * Equipment generation itself (turning the per-entity slice into
 * actual gear) is step 5b — this function only allocates the
 * slice. See docs/gamedesign/power-budget.md §4.1, §4.2, §5.2.
 */

export interface SpawnTemplate extends Gated {
  readonly id: string;
  /**
   * Bypasses `kHard * playerBand` per-entity cap. Use sparingly:
   * the §5.2 escape hatch for designed elite/boss encounters.
   */
  readonly eliteOrBoss?: boolean;
  /**
   * Base power of one fresh instance, **before** equipment. The
   * planner multiplies this by `equipFraction` to size the per-
   * enemy equipment slice.
   */
  readonly P: number;
}

export interface SpawnPick<T extends SpawnTemplate> {
  /** Per-entity equipment slice. Caller passes this to step 5b. */
  readonly equipBudget: number;
  readonly template: T;
}

export interface SpawnPlanOptions<T extends SpawnTemplate> {
  /** Floor difficulty `D`, used by `poolForFloor`. */
  readonly D: number;
  /** Total enemy budget for the floor (e.g. `subBudgets(D).enemy`). */
  readonly enemyBudget: number;
  /**
   * Equipment slice as a fraction of the template's base `P`.
   * `equipBudget = template.P * equipFraction`. Default `0.5`
   * (equipment can be roughly half the enemy's total spend).
   */
  readonly equipFraction?: number;
  /**
   * Per-entity cap multiplier (§5.2). `cost ≤ kHard * playerBand`
   * unless the template is elite/boss. Default `2.0`.
   */
  readonly kHard?: number;
  /**
   * Overshoot tolerance (§4.1). `0.15` means we accept up to 115 %
   * of `enemyBudget`. Default `0.15`.
   */
  readonly maxOvershoot?: number;
  /**
   * Designer's assumed player power at this depth (§5.1). Static,
   * not sampled from the live player. The caller derives this
   * (typically from `D(floor, D0)`).
   */
  readonly playerBand: number;
  readonly pool: readonly T[];
  /**
   * Lorentzian softness for the fit-weighted pick. Lower = pickier.
   * Default `0.30` (a bit looser than item-gen since enemies
   * tolerate more variety).
   */
  readonly softness?: number;
  readonly theme?: string;
  /** Random source — defaults to `Math.random`. Inject for tests. */
  readonly rng?: () => number;
}

const DEFAULT_EQUIP_FRACTION = 0.5;
const DEFAULT_K_HARD = 2.0;
const DEFAULT_MAX_OVERSHOOT = 0.15;
const DEFAULT_SOFTNESS = 0.30;
const SOFTNESS_FLOOR = 1;
/** Defensive iteration cap so a degenerate pool can't loop forever. */
const ITERATION_LIMIT_MULTIPLIER = 100;

function fit(target: number, value: number, softness: number): number {
  const scale = Math.max(SOFTNESS_FLOOR, Math.abs(target) * softness);
  const delta = (target - value) / scale;
  return 1 / (1 + delta * delta);
}

function weightedPick<T>(
  entries: readonly T[],
  weights: readonly number[],
  rng: () => number,
): null | T {
  let total = 0;
  for (const w of weights) total += w;
  if (total <= 0)
    return null;
  let r = rng() * total;
  for (let i = 0; i < entries.length; i++) {
    r -= weights[i];
    if (r < 0)
      return entries[i];
  }
  return entries.at(-1)!;
}

/**
 * Plan a floor's worth of enemy spawns. Returns an array of
 * `{ template, equipBudget }` picks; the caller is responsible
 * for instantiating each one.
 *
 * The function is pure: no entity creation, no global state.
 */
export function spawnEnemiesForFloor<T extends SpawnTemplate>(
  options: SpawnPlanOptions<T>,
): SpawnPick<T>[] {
  const {
    D,
    enemyBudget,
    equipFraction = DEFAULT_EQUIP_FRACTION,
    kHard = DEFAULT_K_HARD,
    maxOvershoot = DEFAULT_MAX_OVERSHOOT,
    playerBand,
    pool,
    rng = Math.random,
    softness = DEFAULT_SOFTNESS,
    theme,
  } = options;

  const result: SpawnPick<T>[] = [];
  if (enemyBudget <= 0)
    return result;

  const gated = poolForFloor(pool, D, theme);
  if (gated.length === 0)
    return result;

  const entityCap = kHard * playerBand;
  const totalCap = enemyBudget * (1 + maxOvershoot);
  const costOf = (t: T) => t.P + t.P * equipFraction;

  let spent = 0;
  let iterations = 0;
  const iterationLimit = gated.length * ITERATION_LIMIT_MULTIPLIER;

  while (iterations++ < iterationLimit) {
    const remaining = enemyBudget - spent;
    if (remaining <= 0)
      break;

    const targetSpend = Math.min(remaining, entityCap);
    const candidates: T[] = [];
    const weights: number[] = [];
    for (const template of gated) {
      const cost = costOf(template);
      if (cost <= 0)
        continue;
      if (spent + cost > totalCap)
        continue;
      if (!template.eliteOrBoss && cost > entityCap)
        continue;
      const w = resolvedWeight(template) * fit(targetSpend, cost, softness);
      if (w <= 0)
        continue;
      candidates.push(template);
      weights.push(w);
    }
    if (candidates.length === 0)
      break;

    const picked = weightedPick(candidates, weights, rng);
    if (picked === null)
      break;
    const cost = costOf(picked);
    result.push({ equipBudget: picked.P * equipFraction, template: picked });
    spent += cost;
  }

  return result;
}
