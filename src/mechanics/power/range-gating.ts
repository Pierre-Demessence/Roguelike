import type { RandomFn } from '@pierre/ecs/modules/rng';

/**
 * Range gating — depth-based content filtering.
 *
 * Content registries (base types, materials, races, enemy templates,
 * unique items, ...) can opt into difficulty-aware availability by
 * declaring optional `minD`, `maxD`, `weight`, and `themes` fields.
 * `poolForFloor` filters a pool against the current floor's `D` value
 * and an optional theme, returning the in-bounds subset.
 *
 * All four fields are optional so existing content keeps working
 * unchanged: an entry with no gating is always available at uniform
 * weight 1.
 *
 * Step 4+ will use the resulting pools for weighted picks; this module
 * only handles filtering. See docs/gamedesign/power-budget.md §3 and
 * docs/plans/power-budget-system.md step 3.
 */

export interface Gated {
  /**
   * Maximum `D` (inclusive) at which this entry is available. Above
   * `maxD` the entry disappears from the pool. Undefined = no upper
   * bound (always available regardless of depth).
   */
  readonly maxD?: number;
  /**
   * Minimum `D` (inclusive) at which this entry becomes available.
   * Undefined = no lower bound (available from floor 1).
   */
  readonly minD?: number;
  /**
   * Relative pick weight when sampling the pool. Defaults to 1
   * (uniform). Must be > 0; non-positive weights are clamped to 0
   * which effectively excludes the entry (a future weighted picker
   * should ignore zero-weight entries).
   *
   * Named `spawnWeight` (not `weight`) to avoid colliding with
   * `BaseType.weight` (item carry-mass) and similar physical-weight
   * fields.
   */
  readonly spawnWeight?: number;
  /**
   * Optional theme tags. When `poolForFloor` is called with a non-null
   * theme, only entries whose `themes` array includes that theme pass
   * the filter. Entries with no `themes` are theme-agnostic and always
   * pass when a theme is requested.
   */
  readonly themes?: readonly string[];
}

/**
 * Resolve an entry's effective spawn weight (defaults to 1). Negative
 * or non-finite values are clamped to 0.
 */
export function resolvedWeight(item: Gated): number {
  if (item.spawnWeight === undefined)
    return 1;
  if (!Number.isFinite(item.spawnWeight) || item.spawnWeight < 0)
    return 0;
  return item.spawnWeight;
}

/**
 * Whether an entry passes the depth + theme gate at difficulty `D`.
 */
export function isAvailable(item: Gated, D: number, theme?: string): boolean {
  if (item.minD !== undefined && D < item.minD)
    return false;
  if (item.maxD !== undefined && D > item.maxD)
    return false;
  if (theme !== undefined && item.themes !== undefined && !item.themes.includes(theme))
    return false;
  return true;
}

/**
 * Filter a content pool by depth (and optional theme). Returns a new
 * array containing only entries that pass `isAvailable`. Entries with
 * an effective weight of 0 are also excluded so callers can treat the
 * result as "things that can be picked right now".
 */
export function poolForFloor<T extends Gated>(
  items: readonly T[],
  D: number,
  theme?: string,
): readonly T[] {
  const out: T[] = [];
  for (const item of items) {
    if (!isAvailable(item, D, theme))
      continue;
    if (resolvedWeight(item) <= 0)
      continue;
    out.push(item);
  }
  return out;
}

/**
 * Pick one entry from a pool, weighted by `spawnWeight`. Returns
 * `null` if the pool is empty or its total weight is non-positive.
 *
 * Callers that have already filtered through `poolForFloor` can pass
 * the result directly. Entries with no `spawnWeight` count as 1
 * (uniform), so this is a drop-in replacement for plain uniform
 * picking once any non-uniform values are authored.
 */
export function pickWeighted<T extends Gated>(
  pool: readonly T[],
  rng: RandomFn,
): null | T {
  if (pool.length === 0)
    return null;
  let total = 0;
  for (const item of pool) total += resolvedWeight(item);
  if (total <= 0)
    return null;
  let r = rng() * total;
  for (const item of pool) {
    r -= resolvedWeight(item);
    if (r < 0)
      return item;
  }
  return pool.at(-1)!;
}
