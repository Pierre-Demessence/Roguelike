import type { EntityId } from '@/components';
import type { Attributes } from '@/components/fighter';
import type { World } from '@/game/world';

import { deriveMaxHp, deriveMaxMp } from '@/content/builders';
import { getEnchantment } from '@/content/registry';

export function getEffectiveAttributes(world: World, entityId: EntityId): Attributes {
  const fighter = world.fighters.get(entityId);
  if (!fighter)
    throw new Error(`Entity ${entityId} has no Fighter component.`);
  const attrs: Attributes = { ...fighter.attributes };
  const equipment = world.equipments.get(entityId);
  if (!equipment)
    return attrs;

  for (const itemId of Object.values(equipment.slots)) {
    if (itemId === null)
      continue;
    const equippable = world.equippables.get(itemId);
    if (!equippable?.enchantmentIds)
      continue;
    for (const enchantmentId of equippable.enchantmentIds) {
      const bonuses = getEnchantment(enchantmentId).attributeBonuses;
      if (!bonuses)
        continue;
      for (const key of Object.keys(bonuses) as (keyof Attributes)[]) {
        attrs[key] += bonuses[key] ?? 0;
      }
    }
  }

  return attrs;
}

export function getEffectiveMaxima(world: World, entityId: EntityId): { maxHp: number; maxMp: number } {
  const fighter = world.fighters.get(entityId);
  if (!fighter)
    throw new Error(`Entity ${entityId} has no Fighter component.`);

  const attrs = getEffectiveAttributes(world, entityId);
  const baseMaxHp = deriveMaxHp(fighter.raceId, fighter.attributes, fighter.level);
  const baseMaxMp = deriveMaxMp(fighter.raceId, fighter.attributes, fighter.level);
  const effectiveMaxHp = deriveMaxHp(fighter.raceId, attrs, fighter.level);
  const effectiveMaxMp = deriveMaxMp(fighter.raceId, attrs, fighter.level);

  return {
    maxHp: Math.max(1, fighter.maxHp + effectiveMaxHp - baseMaxHp),
    maxMp: Math.max(0, fighter.maxMp + effectiveMaxMp - baseMaxMp),
  };
}
