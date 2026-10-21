import type { PlacementContext } from './types';
import type { EntityId } from '@/components';
import type { Role } from '@/map/generation/roles';
import type { SpawnTemplate } from '@/mechanics/power/spawn-planner';
import type { Race } from '@/types/race';

import { creature, materialItem } from '@/content/builders';
import { getAllClassIds, getGameClass, getRace } from '@/content/registry';
import { equipEnemy } from '@/mechanics/power/equip-enemy';
import { pBaseRace } from '@/mechanics/power/p';
import { resolvedWeight } from '@/mechanics/power/range-gating';
import { attributesAtLevel } from '@/mechanics/progression';
import { getValidClassIds, requiresClass } from '@/types/race';

export interface EnemySpawnTemplate extends SpawnTemplate {
  readonly classId?: string;
  readonly displayName: string;
  readonly placement: { readonly role: Role; readonly variant?: string };
  readonly raceId: string;
}

export interface MonsterEntryShape {
  maxD?: number;
  minD?: number;
  placement?: { role: Role; variant?: string };
  raceId: string;
  spawnWeightMul?: number;
  themes?: readonly string[];
}

/**
 * Expand race-centric `MonsterEntry`s into one classless template per
 * race that allows it, plus one classed template per compatible class.
 * Range-gating fields flow from the race registry with optional
 * theme-level overrides.
 */
export function buildSpawnPool(entries: readonly MonsterEntryShape[]): EnemySpawnTemplate[] {
  const allClassIds = getAllClassIds();
  const pool: EnemySpawnTemplate[] = [];

  for (const entry of entries) {
    const race = getRace(entry.raceId);
    const racePower = pBaseRace(race, 1);
    const placement = entry.placement ?? { role: 'Floor' as const };

    const minD = entry.minD ?? race.minD;
    const maxD = entry.maxD ?? race.maxD;
    const themes = entry.themes ?? race.themes;
    const baseWeight = race.spawnWeight ?? 1;
    const spawnWeight = baseWeight * (entry.spawnWeightMul ?? 1);

    if (!requiresClass(race)) {
      pool.push({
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

    const validClassIds = getValidClassIds(race, allClassIds);
    for (const cid of validClassIds) {
      const cls = getGameClass(cid);
      pool.push({
        id: `${entry.raceId}-${cid}`,
        classId: cid,
        displayName: `${race.name} ${cls.name}`,
        maxD,
        minD,
        P: pBaseRaceClass(race, cls),
        placement,
        raceId: entry.raceId,
        spawnWeight,
        themes,
      });
    }
  }

  return pool;
}

/**
 * Class power is currently not modeled: `GameClass` carries no
 * power-affecting fields, so every classed template inherits
 * `pBaseRace(race, 1)`. When classes gain stat/passive content, this
 * helper is the swap point — extend with `+ pBaseClass(cls, 1)`.
 */
function pBaseRaceClass(race: Race, _cls: { id: string; name: string }): number {
  return pBaseRace(race, 1);
}

export function weightedPickTemplate(
  pool: readonly EnemySpawnTemplate[],
  rng: () => number,
): EnemySpawnTemplate | null {
  let total = 0;
  for (const t of pool) total += resolvedWeight(t);
  if (total <= 0)
    return null;
  let r = rng() * total;
  for (const t of pool) {
    r -= resolvedWeight(t);
    if (r < 0)
      return t;
  }
  return pool.at(-1) ?? null;
}

/**
 * Resolve the candidate cell list for a placement spec. Variant-keyed
 * placements fall back to role-only when the variant has no cells —
 * this is intentional so a theme that declares `Surface/lava` placement
 * still spawns when a particular floor seed produced no lava cells.
 */
export function candidateCellsFor(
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

/**
 * Attempt to spawn one creature from a template at a chosen cell, then
 * equip it from `equipBudget`, with gear generated as if the floor were
 * `gearFloor` (the spice pass equips at its shifted depth). Returns true on success, false if every
 * retry hit an occupied cell.
 */
export function spawnOneMonster(
  ctx: PlacementContext,
  template: EnemySpawnTemplate,
  equipBudget: number,
  candidates: readonly { x: number; y: number }[],
  level: number,
  gearFloor = ctx.depth,
  maxRetries = 8,
): boolean {
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    const idx = Math.floor(ctx.rng() * candidates.length);
    const pos = candidates[idx];
    if (ctx.isOccupied(pos.x, pos.y))
      continue;

    const entityTemplate = creature({
      id: template.id,
      name: template.displayName,
      aiType: 'basic',
      attributeOverrides: attributesAtLevel(getRace(template.raceId), level),
      classId: template.classId,
      gold: 10,
      hasEquipment: true,
      hasInventory: true,
      level,
      raceId: template.raceId,
    });

    const enemyId = ctx.spawnAt(entityTemplate, pos.x, pos.y);
    equipMonster(ctx, enemyId, equipBudget, gearFloor);
    return true;
  }
  return false;
}

function equipMonster(
  ctx: PlacementContext,
  enemyId: EntityId,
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

  const result = equipEnemy({ equipBudget, floorD, rng: ctx.rng });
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
