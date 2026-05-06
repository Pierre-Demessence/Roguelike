import type { ArmorStats, Equippable, ShieldStats, WeaponStats } from '@/components/equipment';
import type { Attributes } from '@/components/fighter';
import type { Enchantment } from '@/types/enchantment';
import type { BaseType, Material } from '@/types/material';
import type { Race } from '@/types/race';

import { enhancementStatBonuses } from '@/mechanics/item-modifiers';

import { attributeWeight, STAT_WEIGHTS } from './weights';

/**
 * Pure power-computation functions. No I/O, no world access, no side
 * effects — all inputs explicit. See docs/gamedesign/power-budget.md.
 *
 * `P` is a real number. Higher = stronger. Cursed/penalty content can
 * yield negative `P` via negative stat values.
 */

const W = STAT_WEIGHTS;

export function pWeapon(stats: WeaponStats): number {
  const w = W.equippable;
  return (
    stats.accuracyBonus * w.accuracyBonus
    + stats.armorPenFlat * w.armorPenFlat
    + stats.armorPenPercent * w.armorPenPercent
    + stats.baseCritChance * w.baseCritChance
    + stats.blockBypass * w.blockBypass
    + stats.critMultiplier * w.critMultiplier
    + stats.damageBonus * w.damageBonus
    + stats.damageDice * w.damageDice
    + stats.damageSides * w.damageSides
  );
}

export function pArmor(stats: ArmorStats): number {
  const w = W.equippable;
  return stats.acBonus * w.acBonus + stats.evBonus * w.evBonus;
}

export function pShield(stats: ShieldStats): number {
  const w = W.equippable;
  return (
    stats.blockChance * w.blockChance
    + stats.blockValue * w.blockValue
    + stats.maxBlocksPerTurn * w.maxBlocksPerTurn
  );
}

export function pEnchantment(enchantment: Enchantment): number {
  let p = enchantment.powerModifier ?? 0;
  if (enchantment.attributeBonuses) {
    for (const key of Object.keys(enchantment.attributeBonuses) as (keyof Attributes)[]) {
      p += (enchantment.attributeBonuses[key] ?? 0) * attributeWeight(key);
    }
  }

  const w = W.equippable;
  const weapon = enchantment.weaponStatBonuses;
  if (weapon) {
    p += (weapon.accuracyBonus ?? 0) * w.accuracyBonus;
    p += (weapon.armorPenFlat ?? 0) * w.armorPenFlat;
    p += (weapon.armorPenPercent ?? 0) * w.armorPenPercent;
    p += (weapon.baseCritChance ?? 0) * w.baseCritChance;
    p += (weapon.blockBypass ?? 0) * w.blockBypass;
    p += (weapon.critMultiplier ?? 0) * w.critMultiplier;
    p += (weapon.damageBonus ?? 0) * w.damageBonus;
    p += (weapon.damageDice ?? 0) * w.damageDice;
    p += (weapon.damageSides ?? 0) * w.damageSides;
  }

  const armor = enchantment.armorStatBonuses;
  if (armor) {
    p += (armor.acBonus ?? 0) * w.acBonus;
    p += (armor.evBonus ?? 0) * w.evBonus;
  }

  const shield = enchantment.shieldStatBonuses;
  if (shield) {
    p += (shield.blockChance ?? 0) * w.blockChance;
    p += (shield.blockValue ?? 0) * w.blockValue;
    p += (shield.maxBlocksPerTurn ?? 0) * w.maxBlocksPerTurn;
  }
  return p;
}

export function pStoredEnchantmentExtras(enchantment: Enchantment): number {
  let p = enchantment.powerModifier ?? 0;
  if (enchantment.attributeBonuses) {
    for (const key of Object.keys(enchantment.attributeBonuses) as (keyof Attributes)[]) {
      p += (enchantment.attributeBonuses[key] ?? 0) * attributeWeight(key);
    }
  }
  return p;
}

export function pEnhancement(baseType: BaseType, material: Material, enhancement: number | undefined): number {
  const bonuses = enhancementStatBonuses(baseType, material, enhancement);
  const w = W.equippable;
  let p = 0;
  if (bonuses.weaponStats) {
    p += (bonuses.weaponStats.accuracyBonus ?? 0) * w.accuracyBonus;
    p += (bonuses.weaponStats.damageBonus ?? 0) * w.damageBonus;
  }
  if (bonuses.armorStats) {
    p += (bonuses.armorStats.acBonus ?? 0) * w.acBonus;
    p += (bonuses.armorStats.evBonus ?? 0) * w.evBonus;
  }
  if (bonuses.shieldStats) {
    p += (bonuses.shieldStats.blockValue ?? 0) * w.blockValue;
  }
  return p;
}

export function pModifiedBaseTypeMaterial(
  baseType: BaseType,
  material: Material,
  enhancement: number | undefined = undefined,
  enchantments: readonly Enchantment[] = [],
): number {
  return pBaseTypeMaterial(baseType, material)
    + pEnhancement(baseType, material, enhancement)
    + enchantments.reduce((sum, enchantment) => sum + pEnchantment(enchantment), 0);
}

/**
 * Power of an Equippable component (one piece of gear).
 *
 * `powerModifier` is the escape hatch for properties that don't reduce
 * to stat arithmetic (silver vs undead, Flaming, etc.).
 *
 * `enchantPowers` keeps this function pure: callers resolve enchantment
 * ids and pass already-computed power values.
 */
export function pEquippable(
  eq: Equippable,
  powerModifier = 0,
  enchantPowers: readonly number[] = [],
): number {
  let p = powerModifier;
  if (eq.weaponStats)
    p += pWeapon(eq.weaponStats);
  if (eq.armorStats)
    p += pArmor(eq.armorStats);
  if (eq.shieldStats)
    p += pShield(eq.shieldStats);
  for (const e of enchantPowers) p += e;
  return p;
}

/**
 * Power of a (BaseType, Material) pair without instantiating an
 * Equippable. Used by item generation to score candidate combinations
 * cheaply.
 */
export function pBaseTypeMaterial(baseType: BaseType, material: Material): number {
  const w = W.equippable;
  let p = (baseType.powerModifier ?? 0) + (material.powerModifier ?? 0);

  switch (baseType.category) {
    case 'weapon':
      p += (baseType.damageDice ?? 0) * w.damageDice;
      p += (baseType.damageSides ?? 0) * w.damageSides;
      p += (material.damageMod ?? 0) * w.damageBonus;
      p += (baseType.accuracyBonus ?? 0) * w.accuracyBonus;
      p += (baseType.armorPenFlat ?? 0) * w.armorPenFlat;
      p += (baseType.baseCritChance ?? 0) * w.baseCritChance;
      p += (baseType.blockBypass ?? 0) * w.blockBypass;
      p += (baseType.critMultiplier ?? 0) * w.critMultiplier;
      break;
    case 'armor':
      p += ((baseType.acBonus ?? 0) + (material.acMod ?? 0)) * w.acBonus;
      p += ((baseType.evBonus ?? 0) + (material.evMod ?? 0)) * w.evBonus;
      break;
    case 'shield':
      p += ((baseType.blockValue ?? 0) + (material.blockValueMod ?? 0)) * w.blockValue;
      p += (baseType.blockChance ?? 0) * w.blockChance;
      p += (baseType.maxBlocksPerTurn ?? 0) * w.maxBlocksPerTurn;
      break;
    case 'accessory':
      // Accessories carry no intrinsic stats yet; pure powerModifier territory.
      break;
  }
  return p;
}

/**
 * Power contribution from being a particular race at a particular level.
 *
 * Includes the racial baseline HP/MP pool, regen rates, per-level growth,
 * and the race attribute baseline (`Σ race.baseStats × attributeWeight`).
 * `pAttrsDelta(attrs, race)` then prices only the *deviation* from this
 * baseline, so the same attribute is never charged twice across a live
 * entity's total `P`.
 */
export function pBaseRace(race: Race, level: number): number {
  const w = W.race;
  const lvl = Math.max(1, level);
  let p = race.baseHp * w.baseHp
    + race.baseHpRegen * w.baseHpRegen
    + race.baseMp * w.baseMp
    + race.baseMpRegen * w.baseMpRegen
    + race.hpGrowth * w.hpGrowth * (lvl - 1)
    + race.mpGrowth * w.mpGrowth * (lvl - 1)
    + (race.powerModifier ?? 0);

  for (const key of Object.keys(race.baseStats) as (keyof Attributes)[]) {
    p += race.baseStats[key] * attributeWeight(key);
  }
  return p;
}

/**
 * Power of an entity's attribute vector, charged only for deviation
 * above the race baseline. A "default" member of the race pays 0.
 *
 * See design doc §1.4 for the double-counting rationale.
 */
export function pAttrsDelta(attrs: Attributes, race: Race): number {
  let p = 0;
  for (const key of Object.keys(attrs) as (keyof Attributes)[]) {
    const delta = attrs[key] - race.baseStats[key];
    p += delta * attributeWeight(key);
  }
  return p;
}

export interface FighterPowerInputs {
  attrs: Attributes;
  equippedItemPowers: number[];
  innateAbilityPowers?: number[];
  level: number;
  race: Race;
}

/**
 * Total power of a Fighter-like entity.
 *
 * Caller resolves equipped item powers (each via pEquippable) and any
 * innate ability powers, then passes them as primitives. Keeping this
 * pure means the function has no opinion about the world / ECS / live
 * Race lookups, which makes it trivially testable.
 *
 * Class contribution is currently 0 (classes have no stat bonuses yet —
 * see docs/gamedesign/race-class.md). Add when classes gain stats.
 */
export function pFighter(inputs: FighterPowerInputs): number {
  const equipPower = inputs.equippedItemPowers.reduce((s, n) => s + n, 0);
  const abilityPower = (inputs.innateAbilityPowers ?? []).reduce((s, n) => s + n, 0);
  return (
    pBaseRace(inputs.race, inputs.level)
    + pAttrsDelta(inputs.attrs, inputs.race)
    // + pClass(inputs.classId, inputs.level) — placeholder, classes are stat-less for now
    + equipPower
    + abilityPower
  );
}
