import type { EntityTemplate } from '@pierre/ecs/template';

import type { LootEntry, PlacementContext, PopulatorReport } from './types';
import type { Theme } from '@/map/generation/theme';

import { materialItem } from '@/content/builders';
import { getItemTemplate } from '@/content/registry';
import { evaluateScalable } from '@/map/generation/scalable';
import { D as Dfloor, subBudgets } from '@/mechanics/power/difficulty';
import { getCalibratedD0 } from '@/mechanics/power/entity-p';
import { generateItem } from '@/mechanics/power/item-gen';

/**
 * Default loot populator.
 *
 * Port of the current `populateRoom` density-budgeted item placement.
 * Density is per-table global — the drop count is fixed from Floor cell
 * count × density, then per-entry placement filters are applied.
 */
export const defaultLoot = {
  id: 'default_loot',

  run(theme: Theme, ctx: PlacementContext): PopulatorReport {
    const table = theme.loot;
    if (!table || table.entries.length === 0) {
      return { dropped: 0, placed: 0 };
    }

    // Build the initial eligible-cell pool from all Floor cells.
    // Per-entry placement is applied as a filter per drop (step 4).
    const eligibleCells = ctx.roleCellsOf('Floor');
    if (eligibleCells.length === 0) {
      return { dropped: 0, placed: 0 };
    }

    // Resolve density → total drop count
    const resolvedDensity = evaluateScalable(table.density, ctx.depth);
    const totalDrops = Math.max(0, Math.floor(resolvedDensity * eligibleCells.length));
    if (totalDrops === 0) {
      return { dropped: 0, placed: 0 };
    }

    // Pre-compute targetP for material-kind entries
    const D0 = getCalibratedD0().D_0;
    const Dthis = Dfloor(ctx.depth, D0);
    const targetP = subBudgets(Dthis).loot / Math.max(1, totalDrops);

    let placed = 0;
    let dropped = 0;
    const maxRetries = 4;

    for (let d = 0; d < totalDrops; d++) {
      const entry = weightedPickEntry(table.entries, ctx.rng);
      if (!entry) {
        dropped++;
        continue;
      }

      // Filter eligible cells by entry placement. When a variant is
      // specified but yields zero cells (e.g. a `Surface/lava` placement
      // on a seed that produced no lava cells), fall back to the
      // role-only pool — this is intentional so the entry still has a
      // chance to drop rather than being silently omitted.
      let candidates: readonly { x: number; y: number }[];
      const role = entry.placement?.role ?? 'Floor';
      const variant = entry.placement?.variant;

      if (variant !== undefined) {
        candidates = ctx.variantCellsOf(role, variant);
        if (candidates.length === 0) {
          candidates = ctx.roleCellsOf(role);
        }
      }
      else {
        candidates = ctx.roleCellsOf(role);
      }

      // Retry with a different entry if the filtered pool is exhausted
      let entryAttempts = 0;
      while (candidates.length === 0 && entryAttempts < maxRetries) {
        const alt = weightedPickEntry(table.entries, ctx.rng);
        if (!alt)
          break;
        const altRole = alt.placement?.role ?? 'Floor';
        const altVariant = alt.placement?.variant;
        if (altVariant !== undefined) {
          candidates = ctx.variantCellsOf(altRole, altVariant);
          if (candidates.length === 0) {
            candidates = ctx.roleCellsOf(altRole);
          }
        }
        else {
          candidates = ctx.roleCellsOf(altRole);
        }
        entryAttempts++;
      }

      if (candidates.length === 0) {
        dropped++;
        continue;
      }

      // Pick a random unoccupied cell from candidates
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

      const template = resolveSource(entry, targetP, ctx.depth);
      if (!template) {
        dropped++;
        continue;
      }

      ctx.spawnAt(template, position.x, position.y);
      placed++;
    }

    return { dropped, placed };
  },
};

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
  targetP: number,
  floorD: number,
): EntityTemplate | null {
  const { source } = entry;
  if (source.kind === 'template') {
    return getItemTemplate(source.id);
  }

  // Material kind: call generateItem with the floor's targetP
  const pick = generateItem({ floorD, targetP });
  if (!pick)
    return null;
  return materialItem(pick.baseTypeId, pick.materialId, {
    enchantmentIds: pick.enchantmentIds,
    enhancement: pick.enhancement,
  });
}
