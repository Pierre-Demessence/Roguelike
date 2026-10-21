import type { RandomFn } from '@pierre/ecs/modules/rng';
import type { EntityTemplate } from '@pierre/ecs/template';

import type { LootEntry, PlacementContext, PopulatorReport } from './types';
import type { Theme } from '@/map/generation/theme';

import { materialItem } from '@/content/builders';
import { getItemTemplate } from '@/content/registry';
import { jitter, LOOT_DENSITY, LOOT_FACTOR, premiumAllowance } from '@/mechanics/power/encounter-tuning';
import { generateItem } from '@/mechanics/power/item-gen';

/**
 * Default loot populator (per-encounter parity model).
 *
 * Density-driven flow that mirrors `default-monsters`:
 *
 * 1. `count = floor(density × eligibleFloorCells)` where density is
 *    `theme.lootDensity ?? LOOT_DENSITY`.
 * 2. For each drop, weighted-pick an entry, resolve its placement.
 * 3. The base type is picked by `spawnWeight`, then its premium aims at
 *    `LOOT_FACTOR × premiumAllowance(depth) × (1 ± VARIANCE)`. The target is
 *    a premium, not an entity-sized `P`: floor 1 drops plain baseline items.
 *    `LOOT_FACTOR < 1` keeps loot a step below same-floor enemy gear so
 *    every drop is not at the allowance.
 *
 * Variant placement falls back to role-only when the variant pool is
 * empty (theme declares lava-only loot but the seed produced no lava).
 */
export const defaultLoot = {
  id: 'default_loot',

  run(theme: Theme, ctx: PlacementContext): PopulatorReport {
    const table = theme.loot;
    if (!table || table.entries.length === 0) {
      return { dropped: 0, placed: 0 };
    }

    const eligibleCells = ctx.roleCellsOf('Floor');
    if (eligibleCells.length === 0) {
      return { dropped: 0, placed: 0 };
    }

    const density = theme.lootDensity ?? LOOT_DENSITY;
    const count = Math.max(0, Math.floor(density * eligibleCells.length));
    if (count === 0) {
      return { dropped: 0, placed: 0 };
    }

    const lootPremium = LOOT_FACTOR * premiumAllowance(ctx.depth);

    let placed = 0;
    let dropped = 0;
    const maxRetries = 4;

    for (let d = 0; d < count; d++) {
      const entry = weightedPickEntry(table.entries, ctx.rng);
      if (!entry) {
        dropped++;
        continue;
      }

      let candidates = candidateCellsFor(ctx, entry);
      let entryAttempts = 0;
      while (candidates.length === 0 && entryAttempts < maxRetries) {
        const alt = weightedPickEntry(table.entries, ctx.rng);
        if (!alt)
          break;
        candidates = candidateCellsFor(ctx, alt);
        entryAttempts++;
      }

      if (candidates.length === 0) {
        dropped++;
        continue;
      }

      let position: { x: number; y: number } | null = null;
      for (let attempt = 0; attempt < 8; attempt++) {
        const idx = Math.floor(ctx.rng() * candidates.length);
        const pos = candidates[idx];
        if (!ctx.isOccupied(pos.x, pos.y)) {
          position = pos;
          break;
        }
      }

      if (!position) {
        dropped++;
        continue;
      }

      const premiumTarget = jitter(lootPremium, ctx.rng);
      const template = resolveSource(entry, premiumTarget, ctx.depth, ctx.rng);
      if (!template) {
        dropped++;
        continue;
      }

      ctx.spawnAt(template, position.x, position.y);
      placed++;
    }

    return { diagnostics: { count, density, eligibleCells: eligibleCells.length }, dropped, placed };
  },
};

function candidateCellsFor(
  ctx: PlacementContext,
  entry: LootEntry,
): readonly { x: number; y: number }[] {
  const role = entry.placement?.role ?? 'Floor';
  const variant = entry.placement?.variant;
  if (variant !== undefined) {
    const variantCells = ctx.variantCellsOf(role, variant);
    if (variantCells.length > 0)
      return variantCells;
  }
  return ctx.roleCellsOf(role);
}

function weightedPickEntry(
  entries: readonly LootEntry[],
  rng: () => number,
): LootEntry | null {
  const totalWeight = entries.reduce((sum, e) => sum + e.weight, 0);
  if (totalWeight <= 0)
    return null;
  let target = rng() * totalWeight;
  for (const entry of entries) {
    target -= entry.weight;
    if (target <= 0)
      return entry;
  }
  return entries.at(-1) ?? null;
}

function resolveSource(
  entry: LootEntry,
  premiumTarget: number,
  floorD: number,
  rng: RandomFn,
): EntityTemplate | null {
  const { source } = entry;
  if (source.kind === 'template') {
    return getItemTemplate(source.id);
  }

  const pick = generateItem({ floorD, premiumTarget, rng });
  if (!pick)
    return null;
  return materialItem(pick.baseTypeId, pick.materialId, {
    enchantmentIds: pick.enchantmentIds,
    enhancement: pick.enhancement,
  });
}
