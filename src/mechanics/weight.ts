import type { EntityId } from '@/components';
import type { World } from '@/game/world';

import { attributeModifier, clampStat } from '@/mechanics/dice';
import { getEffectiveAttributes } from '@/mechanics/effective-attributes';

const BASE_CARRY = 60;
const CARRY_PER_STR = 5;

export const EncumbranceTier = {
  Burdened: 'burdened',
  None: 'none',
  Overloaded: 'overloaded',
  Strained: 'strained',
} as const;

export type EncumbranceTier = (typeof EncumbranceTier)[keyof typeof EncumbranceTier];

export interface EncumbranceInfo {
  accuracyPenalty: number;
  canMove: boolean;
  canPickUp: boolean;
  evPenalty: number;
  tier: EncumbranceTier;
}

const TIER_EFFECTS: Record<EncumbranceTier, Omit<EncumbranceInfo, 'tier'>> = {
  [EncumbranceTier.Burdened]: { accuracyPenalty: 0, canMove: true, canPickUp: true, evPenalty: -1 },
  [EncumbranceTier.None]: { accuracyPenalty: 0, canMove: true, canPickUp: true, evPenalty: 0 },
  [EncumbranceTier.Overloaded]: { accuracyPenalty: -2, canMove: false, canPickUp: false, evPenalty: -5 },
  [EncumbranceTier.Strained]: { accuracyPenalty: -1, canMove: true, canPickUp: true, evPenalty: -3 },
};

export function getCarryCapacity(world: World, entityId: EntityId): number {
  const fighter = world.fighters.get(entityId);
  if (!fighter)
    return BASE_CARRY;
  const strMod = attributeModifier(clampStat(getEffectiveAttributes(world, entityId).str));
  return BASE_CARRY + strMod * CARRY_PER_STR;
}

export function getItemWeight(world: World, itemId: EntityId): number {
  return world.itemInfos.get(itemId)?.weight ?? 0;
}

export function getTotalWeight(world: World, entityId: EntityId): number {
  let total = 0;

  const inv = world.inventories.get(entityId);
  if (inv) {
    for (const itemId of inv.items) {
      total += getItemWeight(world, itemId);
    }
  }

  const equip = world.equipments.get(entityId);
  if (equip) {
    for (const itemId of Object.values(equip.slots)) {
      if (itemId !== null) {
        total += getItemWeight(world, itemId);
      }
    }
  }

  return total;
}

export function getEncumbranceTier(carried: number, capacity: number): EncumbranceTier {
  if (capacity <= 0)
    return EncumbranceTier.Overloaded;
  const ratio = carried / capacity;
  if (ratio > 1.66)
    return EncumbranceTier.Overloaded;
  if (ratio > 1.33)
    return EncumbranceTier.Strained;
  if (ratio > 1.0)
    return EncumbranceTier.Burdened;
  return EncumbranceTier.None;
}

export function getEncumbranceInfo(carried: number, capacity: number): EncumbranceInfo {
  const tier = getEncumbranceTier(carried, capacity);
  return { ...TIER_EFFECTS[tier], tier };
}

export function wouldExceedHardCeiling(carried: number, itemWeight: number, capacity: number): boolean {
  return (carried + itemWeight) > capacity * 2;
}
