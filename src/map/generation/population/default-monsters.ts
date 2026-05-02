import type { PlacementContext, PopulatorReport } from './types';
import type { Role } from '@/map/generation/roles';
import type { Theme } from '@/map/generation/theme';
import type { SpawnTemplate } from '@/mechanics/power/spawn-planner';

import { creature, materialItem } from '@/content/builders';
import { getAllClassIds, getGameClass, getRace } from '@/content/registry';
import { evaluateScalable } from '@/map/generation/scalable';
import { D as Dfloor, subBudgets } from '@/mechanics/power/difficulty';
import { getCalibratedD0 } from '@/mechanics/power/entity-p';
import { equipEnemy } from '@/mechanics/power/equip-enemy';
import { pBaseRace } from '@/mechanics/power/p';
import { spawnEnemiesForFloor } from '@/mechanics/power/spawn-planner';
import { getValidClassIds, requiresClass } from '@/types/race';

/**
 * Default monster populator.
 *
 * `MonsterEntry` is race-centric: each entry is one race plus optional
 * theme-level overrides. The populator expands an entry into one
 * `SpawnTemplate` per compatible class (resolved through the race ↔ class
 * compatibility matrix in `getValidClassIds`), plus an optional classless
 * template when the race permits it. Range-gating fields (`minD`, `maxD`,
 * `spawnWeight`, `themes`) flow from the race registry onto each
 * `SpawnTemplate`, so `spawnEnemiesForFloor`'s built-in `poolForFloor`
 * filter does the depth/theme work without a parallel mechanism.
 *
 * Class power is currently irrelevant — `GameClass` carries no
 * power-affecting fields, so every classed template inherits
 * `pBaseRace(race, 1)`. When classes gain power modifiers, swap to
 * `pBaseRace(race, 1) + pBaseClass(cls, 1)` here. Until then the
 * §5.2 per-entity cap is dormant.
 */
export const defaultMonsters = {
  id: 'default_monsters',

  run(theme: Theme, ctx: PlacementContext): PopulatorReport {
    const entries = theme.monsters?.entries;
    if (!entries || entries.length === 0) {
      return { dropped: 0, placed: 0 };
    }

    const allClassIds = getAllClassIds();
    const spawnPool: EnemySpawnTemplate[] = [];

    for (const entry of entries) {
      const race = getRace(entry.raceId);
      const racePower = pBaseRace(race, 1);
      const placement = entry.placement ?? { role: 'Floor' as const };

      // Carry race-level Gated fields onto each template, with optional
      // theme-level overrides. spawnWeightMul is multiplicative on the
      // race's effective weight (default 1).
      const minD = entry.minD ?? race.minD;
      const maxD = entry.maxD ?? race.maxD;
      const themes = entry.themes ?? race.themes;
      const baseWeight = race.spawnWeight ?? 1;
      const spawnWeight = baseWeight * (entry.spawnWeightMul ?? 1);

      // Classless template — only when the race is allowed to be
      // classless (mode==='exclude', or 'include' with empty list does
      // not allow classless; both handled by `requiresClass`).
      if (!requiresClass(race)) {
        spawnPool.push({
          id: entry.raceId,
          displayName: race.name,
          maxD,
          minD,
          P: racePower,
          placement,
          raceId: entry.raceId,
          spawnWeight,
          themes,
        });
      }

      // Classed templates — one per class compatible with this race.
      const validClassIds = getValidClassIds(race, allClassIds);
      for (const cid of validClassIds) {
        const cls = getGameClass(cid);
        spawnPool.push({
          id: `${entry.raceId}-${cid}`,
          classId: cid,
          displayName: `${race.name} ${cls.name}`,
          maxD,
          minD,
          P: racePower,
          placement,
          raceId: entry.raceId,
          spawnWeight,
          themes,
        });
      }
    }

    if (spawnPool.length === 0) {
      return { dropped: 0, placed: 0 };
    }

    const D0 = getCalibratedD0().D_0;
    const Dthis = Dfloor(ctx.depth, D0);
    const enemyBudget = theme.monsters?.budgetOverride !== undefined
      ? evaluateScalable(theme.monsters.budgetOverride, ctx.depth)
      : subBudgets(Dthis).enemy;

    const picks = spawnEnemiesForFloor<EnemySpawnTemplate>({
      D: ctx.depth,
      enemyBudget,
      playerBand: Dthis,
      pool: spawnPool,
      rng: ctx.rng,
      // Themes can opt into theme-tagged race filtering by setting
      // `Race.themes` and matching on the theme id.
      theme: theme.id,
    });

    let placed = 0;
    let dropped = 0;
    const maxRetries = 8;

    for (const pick of picks) {
      const candidates = candidateCellsFor(ctx, pick.template.placement);
      if (candidates.length === 0) {
        dropped++;
        continue;
      }

      let spawned = false;
      for (let attempt = 0; attempt < maxRetries && !spawned; attempt++) {
        const idx = Math.floor(ctx.rng() * candidates.length);
        const pos = candidates[idx];
        if (ctx.isOccupied(pos.x, pos.y))
          continue;

        // creature() respects race.canHaveEquipment / canHaveInventory
        // even when we pass true, so non-gear races remain non-gear.
        const template = creature({
          id: pick.template.id,
          name: pick.template.displayName,
          aiType: 'basic',
          classId: pick.template.classId,
          gold: 10,
          hasEquipment: true,
          hasInventory: true,
          raceId: pick.template.raceId,
        });

        const enemyId = ctx.spawnAt(template, pos.x, pos.y);
        equipMonster(ctx, enemyId, pick.equipBudget, ctx.depth);
        placed++;
        spawned = true;
      }

      if (!spawned)
        dropped++;
    }

    return { dropped, placed };
  },
};

interface EnemySpawnTemplate extends SpawnTemplate {
  readonly classId?: string;
  readonly displayName: string;
  readonly placement: { readonly role: Role; readonly variant?: string };
  readonly raceId: string;
}

/**
 * Resolve the candidate cell list for a placement spec. Variant-keyed
 * placements fall back to role-only when the variant has no cells —
 * this is intentional so a theme that declares `Surface/lava` placement
 * still spawns when a particular floor seed produced no lava cells.
 */
function candidateCellsFor(
  ctx: PlacementContext,
  placement: { role: Role; variant?: string },
): readonly { x: number; y: number }[] {
  if (placement.variant !== undefined) {
    const variantCells = ctx.variantCellsOf(placement.role, placement.variant);
    if (variantCells.length > 0)
      return variantCells;
  }
  return ctx.roleCellsOf(placement.role);
}

function equipMonster(
  ctx: PlacementContext,
  enemyId: number,
  equipBudget: number,
  floorD: number,
): void {
  if (equipBudget <= 0)
    return;

  const world = ctx.world;
  const equip = world.equipments.get(enemyId);
  if (!equip)
    return;

  const enemyPos = world.positions.get(enemyId);
  if (!enemyPos)
    return;

  const result = equipEnemy({ equipBudget, floorD });
  for (const picked of result.items) {
    if (equip.slots[picked.slot] !== null)
      continue;
    const itemTemplate = materialItem(picked.baseTypeId, picked.materialId, {
      enchantmentIds: picked.enchantmentIds,
      enhancement: picked.enhancement,
    });
    const itemId = world.spawn(itemTemplate, { position: { x: enemyPos.x, y: enemyPos.y } });
    world.positions.delete(itemId);
    equip.slots[picked.slot] = itemId;
  }
}
