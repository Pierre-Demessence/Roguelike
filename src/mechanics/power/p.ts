import type { ArmorStats, Equippable, ShieldStats, WeaponStats } from '@/components/equipment';
import type { Attributes } from '@/components/fighter';
import type { Enchantment } from '@/types/enchantment';
import type { BaseType, Material } from '@/types/material';
import type { Race } from '@/types/race';

import { ATTRIBUTE_BASELINE } from '@/mechanics/dice';
import { finalItemStats } from '@/mechanics/item-modifiers';

import { attributeWeight, STAT_WEIGHTS } from './weights';

/**
 * Pure power-computation functions. No I/O, no world access, no side
 * effects — all inputs explicit. See docs/gamedesign/power-budget.md.
 *
 * `P` is a real number. Higher = stronger. Cursed/penalty content can
 * yield negative `P` via negative stat values.
 */

const W = STAT_WEIGHTS;

/** Mean damage of one hit, before crits: `dice * (sides + 1) / 2 + bonus`. */
export function weaponMeanDamage(stats: Pick<WeaponStats, 'damageBonus' | 'damageDice' | 'damageSides'>): number {
  return stats.damageDice * (stats.damageSides + 1) / 2 + stats.damageBonus;
}

/** Extra mean damage per hit from crits: `chance * (multiplier - 1) * meanDamage`. */
export function weaponCritDamage(stats: Pick<WeaponStats, 'baseCritChance' | 'critMultiplier' | 'damageBonus' | 'damageDice' | 'damageSides'>): number {
  return (stats.baseCritChance / 100) * (stats.critMultiplier - 1) * weaponMeanDamage(stats);
}

export function pWeapon(stats: WeaponStats): number {
  const w = W.equippable;
  return (
    (weaponMeanDamage(stats) + weaponCritDamage(stats)) * w.meanDamage
    + stats.accuracyBonus * w.accuracyBonus
    + stats.armorPenFlat * w.armorPenFlat
    + stats.armorPenPercent * w.armorPenPercent
    + stats.blockBypass * w.blockBypass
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

export function pStoredEnchantmentExtras(enchantment: Enchantment): number {
  let p = enchantment.powerModifier ?? 0;
  if (enchantment.attributeBonuses) {
    for (const key of Object.keys(enchantment.attributeBonuses) as (keyof Attributes)[]) {
      p += (enchantment.attributeBonuses[key] ?? 0) * attributeWeight(key);
    }
  }
  return p;
}

/**
 * Power of a candidate item: its final stats (base type, material,
 * enhancement, enchantments) priced like a live item, so the picker's `P` and
 * `pEquippableFromEntity` of the item built from it agree.
 */
export function pModifiedBaseTypeMaterial(
  baseType: BaseType,
  material: Material,
  enhancement: number | undefined = undefined,
  enchantments: readonly Enchantment[] = [],
): number {
  const stats = finalItemStats(baseType, material, enhancement, enchantments);
  return pEquippable(
    { slot: baseType.slot, ...stats },
    (baseType.powerModifier ?? 0) + (material.powerModifier ?? 0),
    enchantments.map(pStoredEnchantmentExtras),
  );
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

/** Power of a plain (BaseType, Material) pair: no enhancement, no enchantment. */
export function pBaseTypeMaterial(baseType: BaseType, material: Material): number {
  return pModifiedBaseTypeMaterial(baseType, material);
}

/**
 * Power contribution from being a particular race at a particular level.
 *
 * Includes the HP/MP pools (`deriveMaxHp` / `deriveMaxMp` without the CON / INT term,
 * so level 1 already holds one level of growth), regen rates, and the race
 * attribute baseline above the neutral 10 (`Σ (baseStat - 10) × attributeWeight`),
 * so a race with all-10 attributes and no pools or regen prices 0.
 * `pAttrsDelta(attrs, race)` then prices only the *deviation* from this
 * baseline, so the same attribute is never charged twice across a live
 * entity's total `P`.
 */
export function pBaseRace(race: Race, level: number): number {
  const w = W.race;
  const lvl = Math.max(1, level);
  let p = w.hp * (race.baseHp + lvl * race.hpGrowth)
    + race.baseHpRegen * w.hpRegen
    + w.mp * (race.baseMp + lvl * race.mpGrowth)
    + race.baseMpRegen * w.mpRegen
    + (race.powerModifier ?? 0);

  for (const key of Object.keys(race.baseStats) as (keyof Attributes)[]) {
    p += (race.baseStats[key] - ATTRIBUTE_BASELINE) * attributeWeight(key);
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
