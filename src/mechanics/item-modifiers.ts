import type { ArmorStats, Equippable, ShieldStats, WeaponStats } from '@/components/equipment';
import type { ItemInfo } from '@/components/item-info';
import type { Enchantment } from '@/types/enchantment';
import type { BaseType, Material } from '@/types/material';

export interface MaterialItemModifiers {
  enchantmentIds?: readonly string[];
  enhancement?: number;
}

export interface EnhancementStatBonuses {
  armorStats?: Partial<ArmorStats>;
  shieldStats?: Partial<ShieldStats>;
  weaponStats?: Partial<Omit<WeaponStats, 'twoHanded'>>;
}

export function normalizeEnhancement(enhancement: number | undefined): number | undefined {
  if (enhancement == null || enhancement === 0)
    return undefined;
  if (!Number.isInteger(enhancement) || enhancement < 1 || enhancement > 9) {
    throw new Error(`Enhancement must be an integer from 0 to 9; received ${enhancement}.`);
  }
  return enhancement;
}

function hasStats(bonuses: EnhancementStatBonuses): boolean {
  return Object.values(bonuses).some(stats => stats !== undefined && Object.keys(stats).length > 0);
}

export function enhancementStatBonuses(baseType: BaseType, material: Material, enhancement: number | undefined): EnhancementStatBonuses {
  const amount = normalizeEnhancement(enhancement);
  if (amount === undefined)
    return {};

  switch (baseType.category) {
    case 'weapon':
      return { weaponStats: { accuracyBonus: amount, damageBonus: amount } };
    case 'armor': {
      const acBonus = (baseType.acBonus ?? 0) + (material.acMod ?? 0);
      const evBonus = (baseType.evBonus ?? 0) + (material.evMod ?? 0);
      const armorStats: Partial<ArmorStats> = {};
      if (acBonus > 0)
        armorStats.acBonus = amount;
      if (evBonus > 0)
        armorStats.evBonus = amount;
      return Object.keys(armorStats).length > 0 ? { armorStats } : {};
    }
    case 'shield':
      return { shieldStats: { blockValue: amount } };
    case 'accessory':
      return {};
  }
}

/** Stats a base type and material give an item before any enhancement or enchantment. */
export function baseItemStats(baseType: BaseType, material: Material): Pick<Equippable, 'armorStats' | 'shieldStats' | 'weaponStats'> {
  switch (baseType.category) {
    case 'weapon':
      return {
        weaponStats: {
          accuracyBonus: baseType.accuracyBonus ?? 0,
          accuracyFalloffPerTile: baseType.accuracyFalloffPerTile,
          armorPenFlat: baseType.armorPenFlat ?? 0,
          armorPenPercent: 0,
          baseCritChance: baseType.baseCritChance ?? 0,
          blockBypass: baseType.blockBypass ?? 0,
          critMultiplier: baseType.critMultiplier ?? 2,
          damageBonus: material.damageMod ?? 0,
          damageDice: baseType.damageDice ?? 1,
          damageSides: baseType.damageSides ?? 4,
          range: baseType.range,
          twoHanded: baseType.twoHanded ?? false,
        },
      };
    case 'shield':
      return {
        shieldStats: {
          blockChance: baseType.blockChance ?? 0,
          blockValue: (baseType.blockValue ?? 0) + (material.blockValueMod ?? 0),
          maxBlocksPerTurn: baseType.maxBlocksPerTurn ?? 1,
        },
      };
    case 'armor':
    case 'accessory':
      return {
        armorStats: {
          acBonus: (baseType.acBonus ?? 0) + (material.acMod ?? 0),
          evBonus: (baseType.evBonus ?? 0) + (material.evMod ?? 0),
        },
      };
  }
}

/**
 * Final stats of a generated item: base type and material, then the
 * enhancement, then each enchantment. The one place these compose, shared by
 * item construction and by the picker's pricing, so a candidate and the item
 * built from it cannot disagree on `P`.
 */
export function finalItemStats(
  baseType: BaseType,
  material: Material,
  enhancement: number | undefined,
  enchantments: readonly Enchantment[],
): Pick<Equippable, 'armorStats' | 'shieldStats' | 'weaponStats'> {
  const equippable = { slot: baseType.slot, ...baseItemStats(baseType, material) };
  applyEnhancement(equippable, baseType, material, enhancement);
  for (const enchantment of enchantments) {
    applyEnchantmentStats(equippable, enchantment);
  }
  return equippable;
}

export function canApplyEnhancement(baseType: BaseType, material: Material, enhancement = 1): boolean {
  return hasStats(enhancementStatBonuses(baseType, material, enhancement));
}

export function applyEnhancement(equippable: Equippable, baseType: BaseType, material: Material, enhancement: number | undefined): void {
  const amount = normalizeEnhancement(enhancement);
  if (amount === undefined)
    return;
  const bonuses = enhancementStatBonuses(baseType, material, amount);
  if (!hasStats(bonuses)) {
    throw new Error(`Enhancement +${amount} has no effect on ${material.name} ${baseType.name}.`);
  }
  if (bonuses.weaponStats) {
    if (!equippable.weaponStats)
      throw new Error(`Weapon enhancement cannot be applied to ${baseType.name}.`);
    equippable.weaponStats.accuracyBonus += bonuses.weaponStats.accuracyBonus ?? 0;
    equippable.weaponStats.damageBonus += bonuses.weaponStats.damageBonus ?? 0;
  }
  if (bonuses.armorStats) {
    if (!equippable.armorStats)
      throw new Error(`Armor enhancement cannot be applied to ${baseType.name}.`);
    equippable.armorStats.acBonus += bonuses.armorStats.acBonus ?? 0;
    equippable.armorStats.evBonus += bonuses.armorStats.evBonus ?? 0;
  }
  if (bonuses.shieldStats) {
    if (!equippable.shieldStats)
      throw new Error(`Shield enhancement cannot be applied to ${baseType.name}.`);
    equippable.shieldStats.blockValue += bonuses.shieldStats.blockValue ?? 0;
  }
  equippable.enhancement = amount;
}

export function isEnchantmentAllowed(enchantment: Enchantment, baseType: BaseType): boolean {
  if (enchantment.allowedCategories && !enchantment.allowedCategories.includes(baseType.category))
    return false;
  if (enchantment.allowedSlots && !enchantment.allowedSlots.includes(baseType.slot))
    return false;
  if (enchantment.allowedBaseTypeIds && !enchantment.allowedBaseTypeIds.includes(baseType.id))
    return false;
  return true;
}

export function assertEnchantmentAllowed(enchantment: Enchantment, baseType: BaseType): void {
  if (!isEnchantmentAllowed(enchantment, baseType)) {
    throw new Error(`Enchantment '${enchantment.id}' cannot be applied to base type '${baseType.id}'.`);
  }
}

/** Add an enchantment's stat bonuses to an equippable's stats; weight is handled by `applyEnchantment`. */
function applyEnchantmentStats(equippable: Equippable, enchantment: Enchantment): void {
  if (enchantment.weaponStatBonuses) {
    if (!equippable.weaponStats)
      throw new Error(`Weapon enchantment '${enchantment.id}' requires weapon stats.`);
    equippable.weaponStats.accuracyBonus += enchantment.weaponStatBonuses.accuracyBonus ?? 0;
    equippable.weaponStats.armorPenFlat += enchantment.weaponStatBonuses.armorPenFlat ?? 0;
    equippable.weaponStats.armorPenPercent += enchantment.weaponStatBonuses.armorPenPercent ?? 0;
    equippable.weaponStats.baseCritChance += enchantment.weaponStatBonuses.baseCritChance ?? 0;
    equippable.weaponStats.blockBypass += enchantment.weaponStatBonuses.blockBypass ?? 0;
    equippable.weaponStats.critMultiplier += enchantment.weaponStatBonuses.critMultiplier ?? 0;
    equippable.weaponStats.damageBonus += enchantment.weaponStatBonuses.damageBonus ?? 0;
    equippable.weaponStats.damageDice += enchantment.weaponStatBonuses.damageDice ?? 0;
    equippable.weaponStats.damageSides += enchantment.weaponStatBonuses.damageSides ?? 0;
  }
  if (enchantment.armorStatBonuses) {
    if (!equippable.armorStats)
      throw new Error(`Armor enchantment '${enchantment.id}' requires armor stats.`);
    equippable.armorStats.acBonus += enchantment.armorStatBonuses.acBonus ?? 0;
    equippable.armorStats.evBonus += enchantment.armorStatBonuses.evBonus ?? 0;
  }
  if (enchantment.shieldStatBonuses) {
    if (!equippable.shieldStats)
      throw new Error(`Shield enchantment '${enchantment.id}' requires shield stats.`);
    equippable.shieldStats.blockChance += enchantment.shieldStatBonuses.blockChance ?? 0;
    equippable.shieldStats.blockValue += enchantment.shieldStatBonuses.blockValue ?? 0;
    equippable.shieldStats.maxBlocksPerTurn += enchantment.shieldStatBonuses.maxBlocksPerTurn ?? 0;
  }
}

export function applyEnchantment(equippable: Equippable, itemInfo: ItemInfo, enchantment: Enchantment): void {
  applyEnchantmentStats(equippable, enchantment);

  let weightAdd = enchantment.weightFlatAdd ?? 0;
  if (enchantment.weightMultiplierAdd !== undefined) {
    const multiplierAdd = Math.ceil(itemInfo.weight * enchantment.weightMultiplierAdd);
    weightAdd += multiplierAdd > 0 ? multiplierAdd : 1;
  }
  itemInfo.weight = Math.max(0, itemInfo.weight + weightAdd);
}

export function modifiedItemName(baseName: string, enhancement: number | undefined, enchantments: readonly Enchantment[]): string {
  const amount = normalizeEnhancement(enhancement);
  const prefixes = enchantments.filter(enchantment => enchantment.placement === 'prefix').map(enchantment => enchantment.name);
  const suffixes = enchantments.filter(enchantment => enchantment.placement === 'suffix').map(enchantment => enchantment.name);

  let name = [...prefixes, baseName].join(' ');
  if (amount !== undefined)
    name += ` +${amount}`;
  if (suffixes.length > 0)
    name += ` ${suffixes.join(' ')}`;
  return name;
}
