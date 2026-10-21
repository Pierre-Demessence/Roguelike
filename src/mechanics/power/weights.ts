import type { ArmorStats, ShieldStats, WeaponStats } from '@/components/equipment';
import type { Attributes } from '@/components/fighter';

/**
 * Per-stat power weight table — single source of truth for `P` computation.
 *
 * `P` of any thing is `Σ STAT_WEIGHTS[key] · stat[key] (+ powerModifier)`.
 *
 * Values here are **placeholder calibration anchors**, not balance-final.
 * Step 6 of the power-budget plan tunes them via playtesting. The shape
 * (which stats exist, their relative scale) is the load-bearing claim of
 * this file; the magnitudes are not.
 *
 * Policy (see docs/gamedesign/power-budget.md §1.1):
 * - Combat attributes share the same weight to avoid privileging any build.
 * - PER and LCK get smaller weights (utility/meta, not core combat).
 * - `weight: 0` for now — encumbrance prices weight in gameplay terms.
 * - All weights are positive; negative `P` comes from negative stat values
 *   (e.g. cursed enchant gives `−2 accuracy`), not from negative weights.
 *
 * Type derivation: Combat/Utility/Equippable weight shapes are derived
 * from the canonical type definitions (`Attributes`, `WeaponStats`,
 * `ArmorStats`, `ShieldStats`) so renaming or adding a numeric stat
 * forces a corresponding weight entry. `RaceStatWeights` stays explicit:
 * most fields on `Race` (id, name, glyph, classRestriction…) are not
 * priced, so deriving from `keyof Race` would be wrong.
 */

/** Pick keys whose value type is `number`. Filters out booleans, etc. */
type NumericKeys<T> = { [K in keyof T]-?: T[K] extends number ? K : never }[keyof T];

type AttributeKeyAssertion<T extends keyof Attributes> = T;

export type UtilityAttribute = AttributeKeyAssertion<'lck' | 'per'>;
export type CombatAttribute = Exclude<keyof Attributes, UtilityAttribute>;
/** Weapon stats priced together through `meanDamage` (dice, sides, bonus, and crit chance and multiplier). */
type MeanDamageStatKey = 'baseCritChance' | 'critMultiplier' | 'damageBonus' | 'damageDice' | 'damageSides';

export type EquippableStatKey
  = | Exclude<NumericKeys<WeaponStats>, MeanDamageStatKey>
    | NumericKeys<ArmorStats>
    | NumericKeys<ShieldStats>
    | 'meanDamage'
    | 'weight';

export type CombatAttributeWeights = Record<CombatAttribute, number>;
export type UtilityAttributeWeights = Record<UtilityAttribute, number>;
export type EquippableStatWeights = Record<EquippableStatKey, number>;

/** One price per HP point and per MP point, whether it comes from the base pool or from growth. */
export interface RaceStatWeights {
  hp: number;
  hpRegen: number;
  mp: number;
  mpRegen: number;
}

export interface StatWeights {
  combatAttributes: CombatAttributeWeights;
  equippable: EquippableStatWeights;
  race: RaceStatWeights;
  utilityAttributes: UtilityAttributeWeights;
}

const COMBAT_ATTR_WEIGHT = 1.0;

export const STAT_WEIGHTS: StatWeights = {
  combatAttributes: {
    agi: COMBAT_ATTR_WEIGHT,
    con: COMBAT_ATTR_WEIGHT,
    dex: COMBAT_ATTR_WEIGHT,
    int: COMBAT_ATTR_WEIGHT,
    str: COMBAT_ATTR_WEIGHT,
    wil: COMBAT_ATTR_WEIGHT,
  },
  equippable: {
    acBonus: 1.5,
    accuracyBonus: 0.5,
    armorPenFlat: 1.0,
    // A fraction (0..1), unlike the 0..100 chance stats: 5 per 1.0 is 0.05 per percent point.
    armorPenPercent: 5.0,
    blockBypass: 0.05,
    blockChance: 0.05,
    blockValue: 1.0,
    evBonus: 1.5,
    maxBlocksPerTurn: 1.0,
    // Per point of mean damage per hit, crit included: `dice * (sides + 1) / 2 + damageBonus`.
    meanDamage: 2.0,
    weight: 0,
  },
  race: {
    hp: 0.2,
    hpRegen: 4.0,
    mp: 0.15,
    mpRegen: 3.0,
  },
  utilityAttributes: {
    lck: 0.4,
    per: 0.4,
  },
};

const COMBAT_ATTR_KEYS: readonly CombatAttribute[] = ['agi', 'con', 'dex', 'int', 'str', 'wil'];
const UTILITY_ATTR_KEYS: readonly UtilityAttribute[] = ['lck', 'per'];

export function attributeWeight(key: keyof Attributes): number {
  if ((COMBAT_ATTR_KEYS as readonly string[]).includes(key)) {
    return STAT_WEIGHTS.combatAttributes[key as CombatAttribute];
  }
  if ((UTILITY_ATTR_KEYS as readonly string[]).includes(key)) {
    return STAT_WEIGHTS.utilityAttributes[key as UtilityAttribute];
  }
  return 0;
}
