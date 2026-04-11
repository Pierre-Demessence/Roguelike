import type { ComponentDef } from '@/ecs/component-store';

import { asNumber, asObject } from '@/ecs/validation';

export const EquipmentSlot = {
  Body: 'body',
  Feet: 'feet',
  Head: 'head',
  MainHand: 'mainHand',
  OffHand: 'offHand',
} as const;
export type EquipmentSlot = (typeof EquipmentSlot)[keyof typeof EquipmentSlot];

/** Weapon damage in NdS notation, plus an accuracy modifier on hit rolls. */
export interface WeaponStats {
  accuracyBonus: number;
  /** Number of dice to roll (the N in NdS, e.g. 2 in "2d6"). */
  damageDice: number;
  /** Sides per die (the S in NdS, e.g. 6 in "2d6"). */
  damageSides: number;
}

/** Armor bonuses — acBonus reduces damage, evBonus adjusts evasion (can be negative for heavy armor). */
export interface ArmorStats {
  acBonus: number;
  evBonus: number;
}

export interface Equippable {
  armorStats?: ArmorStats;
  slot: EquipmentSlot;
  weaponStats?: WeaponStats;
}

function parseWeaponStats(raw: unknown, label: string): WeaponStats {
  const p = asObject(raw, label);
  return {
    accuracyBonus: asNumber(p.accuracyBonus, `${label}.accuracyBonus`),
    damageDice: asNumber(p.damageDice, `${label}.damageDice`),
    damageSides: asNumber(p.damageSides, `${label}.damageSides`),
  };
}

function parseArmorStats(raw: unknown, label: string): ArmorStats {
  const p = asObject(raw, label);
  return {
    acBonus: asNumber(p.acBonus, `${label}.acBonus`),
    evBonus: asNumber(p.evBonus, `${label}.evBonus`),
  };
}

export const EquippableDef: ComponentDef<Equippable> = {
  name: 'equippables',
  serialize: v => structuredClone(v),
  deserialize(raw, label) {
    const p = asObject(raw, label);
    const slot = String(p.slot);
    if (!Object.values(EquipmentSlot).includes(slot as EquipmentSlot)) {
      throw new Error(`${label}.slot is not a supported equipment slot.`);
    }
    return {
      armorStats: p.armorStats ? parseArmorStats(p.armorStats, `${label}.armorStats`) : undefined,
      slot: slot as EquipmentSlot,
      weaponStats: p.weaponStats ? parseWeaponStats(p.weaponStats, `${label}.weaponStats`) : undefined,
    };
  },
};
