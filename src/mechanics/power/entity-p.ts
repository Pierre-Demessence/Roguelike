import type { CalibrationResult } from './difficulty';
import type { EntityId } from '@/components';
import type { World } from '@/game/world';

import { getEnchantment, getRace } from '@/content/registry';

import { ALPHA, calibrateD0 } from './difficulty';
import { pEquippable, pFighter, pStoredEnchantmentExtras } from './p';

/**
 * Live-entity power computation — the bridge between pure `P` math and the
 * running game world. Used by the dev overlay (step 2b) to surface
 * realized `P` per floor for calibration diagnostics.
 *
 * Nothing here is in the hot path. UI consumers call these once per turn.
 */

/**
 * `P` of an equippable entity. Returns 0 if the entity isn't actually an
 * equippable (defensive — callers should pre-filter, but the panel iterates
 * heterogeneous tag stores).
 */
export function pEquippableFromEntity(world: World, eid: EntityId): number {
  const equippable = world.equippables.get(eid);
  if (!equippable)
    return 0;
  const enchantPowers = (equippable.enchantmentIds ?? []).map(id => pStoredEnchantmentExtras(getEnchantment(id)));
  return pEquippable(equippable, 0, enchantPowers);
}

/**
 * `P` of a Fighter-like entity (player or enemy). Resolves race, level,
 * attributes, and equipped items from the world. Returns 0 if the entity
 * has no Fighter component.
 */
export function pFighterFromEntity(world: World, eid: EntityId): number {
  const fighter = world.fighters.get(eid);
  if (!fighter)
    return 0;
  const race = getRace(fighter.raceId);
  const equipment = world.equipments.get(eid);
  const equippedItemPowers: number[] = [];
  if (equipment) {
    for (const slotId of Object.values(equipment.slots)) {
      if (slotId === null)
        continue;
      equippedItemPowers.push(pEquippableFromEntity(world, slotId));
    }
  }
  return pFighter({
    attrs: fighter.attributes,
    equippedItemPowers,
    level: fighter.level,
    race,
  });
}

export interface FloorRealizedPower {
  enemies: number;
  enemyCount: number;
  hazards: number;
  loot: number;
  lootCount: number;
}

/**
 * Sum realized `P` across every relevant entity currently on the active
 * floor. "Realized" = the `P` actually present, not the budget the
 * generator was allowed to spend. The diagnostic question is whether
 * the two roughly agree.
 *
 * - **enemies**: `P` of every Fighter that is not the player and not dead.
 * - **loot**: `P` of every Equippable currently sitting on the map (i.e.
 *   has a Position — equipped or inventory items have no Position).
 * - **hazards**: 0 for now (no traps in the game yet).
 */
export function computeFloorRealizedPower(world: World, playerId: EntityId): FloorRealizedPower {
  let enemies = 0;
  let enemyCount = 0;
  for (const eid of world.fighters.keys()) {
    if (eid === playerId)
      continue;
    if (world.dead.has(eid))
      continue;
    enemies += pFighterFromEntity(world, eid);
    enemyCount++;
  }

  let loot = 0;
  let lootCount = 0;
  for (const eid of world.equippables.keys()) {
    if (!world.positions.has(eid))
      continue;
    loot += pEquippableFromEntity(world, eid);
    lootCount++;
  }

  return { enemies, enemyCount, hazards: 0, loot, lootCount };
}

let cached: CalibrationResult | null = null;

/**
 * Lazily memoized calibration. Computes on first access (after content
 * loader has populated the registry) and caches forever. Resetting is
 * intentionally not exposed: in practice content is static after boot.
 */
export function getCalibratedD0(alpha: number = ALPHA): CalibrationResult {
  if (cached === null || cached.alpha !== alpha) {
    cached = calibrateD0(alpha);
  }
  return cached;
}
