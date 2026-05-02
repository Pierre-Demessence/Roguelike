import type { EntityId } from '@/components';
import type { Equippable } from '@/components/equipment';
import type { Attributes } from '@/components/fighter';
import type { World } from '@/game/world';
import type { Enchantment } from '@/types/enchantment';

import { getEnchantment, getRace } from '@/content/registry';

import { attributeWeight, STAT_WEIGHTS } from './weights';

/**
 * Per-stat power breakdown — dev/inspector view of how `P` decomposes.
 *
 * Each row aggregates one **gameplay-meaningful stat** rather than one
 * primitive, e.g. weapon damage rolls all collapse into one "Damage"
 * row instead of three rows for dice/sides/bonus. Rationale: this is
 * a UI-facing diagnostic; readability beats micro-attribution.
 *
 * Total of all rows must equal the corresponding `pEquippable*` /
 * `pFighter*` result. Tested in p-breakdown.test.ts.
 */
export interface PBreakdownRow {
  label: string;
  value: number;
}

export interface PBreakdown {
  rows: PBreakdownRow[];
  total: number;
}

const W = STAT_WEIGHTS;

function pushIf(rows: PBreakdownRow[], label: string, value: number) {
  if (value !== 0)
    rows.push({ label, value });
}

function breakdownWeapon(rows: PBreakdownRow[], stats: NonNullable<Equippable['weaponStats']>) {
  const w = W.equippable;
  const damage
    = stats.damageDice * w.damageDice
      + stats.damageSides * w.damageSides
      + stats.damageBonus * w.damageBonus;
  pushIf(rows, 'Damage', damage);
  pushIf(rows, 'Accuracy', stats.accuracyBonus * w.accuracyBonus);
  pushIf(rows, 'Crit', stats.baseCritChance * w.baseCritChance + stats.critMultiplier * w.critMultiplier);
  pushIf(rows, 'Armor Pen', stats.armorPenFlat * w.armorPenFlat + stats.armorPenPercent * w.armorPenPercent);
  pushIf(rows, 'Block Bypass', stats.blockBypass * w.blockBypass);
}

function breakdownArmor(rows: PBreakdownRow[], stats: NonNullable<Equippable['armorStats']>) {
  const w = W.equippable;
  pushIf(rows, 'AC', stats.acBonus * w.acBonus);
  pushIf(rows, 'EV', stats.evBonus * w.evBonus);
}

function breakdownShield(rows: PBreakdownRow[], stats: NonNullable<Equippable['shieldStats']>) {
  const w = W.equippable;
  pushIf(rows, 'Block Chance', stats.blockChance * w.blockChance);
  pushIf(rows, 'Block Value', stats.blockValue * w.blockValue);
  pushIf(rows, 'Blocks/Turn', stats.maxBlocksPerTurn * w.maxBlocksPerTurn);
}

function attrLabel(key: keyof Attributes): string {
  return key.toUpperCase();
}

function breakdownEnchantmentInto(rows: PBreakdownRow[], enchantment: Enchantment) {
  const prefix = enchantment.name ? `${enchantment.name}: ` : '';
  pushIf(rows, `${prefix}base`, enchantment.powerModifier ?? 0);

  if (enchantment.attributeBonuses) {
    for (const key of Object.keys(enchantment.attributeBonuses) as (keyof Attributes)[]) {
      const v = (enchantment.attributeBonuses[key] ?? 0) * attributeWeight(key);
      pushIf(rows, `${prefix}${attrLabel(key)}`, v);
    }
  }

  const w = W.equippable;
  const weapon = enchantment.weaponStatBonuses;
  if (weapon) {
    const damage
      = (weapon.damageDice ?? 0) * w.damageDice
        + (weapon.damageSides ?? 0) * w.damageSides
        + (weapon.damageBonus ?? 0) * w.damageBonus;
    pushIf(rows, `${prefix}Damage`, damage);
    pushIf(rows, `${prefix}Accuracy`, (weapon.accuracyBonus ?? 0) * w.accuracyBonus);
    pushIf(rows, `${prefix}Crit`, (weapon.baseCritChance ?? 0) * w.baseCritChance + (weapon.critMultiplier ?? 0) * w.critMultiplier);
    pushIf(rows, `${prefix}Armor Pen`, (weapon.armorPenFlat ?? 0) * w.armorPenFlat + (weapon.armorPenPercent ?? 0) * w.armorPenPercent);
    pushIf(rows, `${prefix}Block Bypass`, (weapon.blockBypass ?? 0) * w.blockBypass);
  }

  const armor = enchantment.armorStatBonuses;
  if (armor) {
    pushIf(rows, `${prefix}AC`, (armor.acBonus ?? 0) * w.acBonus);
    pushIf(rows, `${prefix}EV`, (armor.evBonus ?? 0) * w.evBonus);
  }

  const shield = enchantment.shieldStatBonuses;
  if (shield) {
    pushIf(rows, `${prefix}Block Chance`, (shield.blockChance ?? 0) * w.blockChance);
    pushIf(rows, `${prefix}Block Value`, (shield.blockValue ?? 0) * w.blockValue);
    pushIf(rows, `${prefix}Blocks/Turn`, (shield.maxBlocksPerTurn ?? 0) * w.maxBlocksPerTurn);
  }
}

/**
 * Breakdown of an equippable entity's `P`. Rows are stat-aggregated
 * (e.g. weapon dice/sides/bonus collapse to "Damage"). Enchantment
 * rows are prefixed with the enchantment name. Enhancement rows are
 * prefixed with `+N`.
 *
 * Returns `{ rows: [], total: 0 }` if the entity has no Equippable.
 */
export function breakdownEquippableFromEntity(world: World, eid: EntityId): PBreakdown {
  const eq = world.equippables.get(eid);
  if (!eq)
    return { rows: [], total: 0 };

  const rows: PBreakdownRow[] = [];

  if (eq.weaponStats)
    breakdownWeapon(rows, eq.weaponStats);
  if (eq.armorStats)
    breakdownArmor(rows, eq.armorStats);
  if (eq.shieldStats)
    breakdownShield(rows, eq.shieldStats);

  for (const id of eq.enchantmentIds ?? []) {
    breakdownEnchantmentInto(rows, getEnchantment(id));
  }

  // Enhancement rows are derived from baseType+material, which we don't
  // store on the entity. The enhancement stat deltas are already baked
  // into eq.weaponStats/armorStats/shieldStats by item generation, so
  // they're already accounted for above. No separate row needed at
  // entity-time.

  const total = rows.reduce((s, r) => s + r.value, 0);
  return { rows, total };
}

/**
 * Breakdown of a Fighter-like entity's `P`. One row per priced
 * primitive (HP / HP Regen / MP / MP Regen / each attribute baseline /
 * each attribute delta), plus an aggregated "Items: +K" row summing
 * all equipped item powers. Race `powerModifier` lands in a
 * "Race" row when non-zero.
 *
 * Per design discussion: an enchantment that contributes attributes
 * stays inside the item's `P` (i.e. inside the "Items" sum), it does
 * not bleed into the per-attribute rows.
 */
export function breakdownFighterFromEntity(world: World, eid: EntityId): PBreakdown {
  const fighter = world.fighters.get(eid);
  if (!fighter)
    return { rows: [], total: 0 };

  const race = getRace(fighter.raceId);
  const rows: PBreakdownRow[] = [];
  const wRace = W.race;
  const lvl = Math.max(1, fighter.level);

  pushIf(rows, 'HP', race.baseHp * wRace.baseHp + race.hpGrowth * wRace.hpGrowth * (lvl - 1));
  pushIf(rows, 'HP Regen', race.baseHpRegen * wRace.baseHpRegen);
  pushIf(rows, 'MP', race.baseMp * wRace.baseMp + race.mpGrowth * wRace.mpGrowth * (lvl - 1));
  pushIf(rows, 'MP Regen', race.baseMpRegen * wRace.baseMpRegen);
  pushIf(rows, 'Race', race.powerModifier ?? 0);

  // Per-attribute rows: race baseline + delta from baseline.
  // NOTE: until the race-baseline calibration fix lands (see
  // docs/plans/race-attribute-baseline-fix.md), `pBaseRace` does NOT
  // include race.baseStats, so charging it here would diverge from
  // pFighter. We mirror the current pricing instead: only the delta.
  // After the fix, this section should also charge race.baseStats.
  for (const key of Object.keys(fighter.attributes) as (keyof Attributes)[]) {
    const delta = fighter.attributes[key] - race.baseStats[key];
    pushIf(rows, `Base ${attrLabel(key)}`, delta * attributeWeight(key));
  }

  const equipment = world.equipments.get(eid);
  let itemsTotal = 0;
  if (equipment) {
    for (const slotId of Object.values(equipment.slots)) {
      if (slotId === null)
        continue;
      itemsTotal += breakdownEquippableFromEntity(world, slotId).total;
    }
  }
  pushIf(rows, 'Items', itemsTotal);

  const total = rows.reduce((s, r) => s + r.value, 0);
  return { rows, total };
}
