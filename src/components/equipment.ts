import type { ComponentDef } from '@/core/component-store';
import { asNumber, asObject } from '@/persistence/save-load';

export const EquipmentSlot = {
  MainHand: 'mainHand',
  OffHand: 'offHand',
  Body: 'body',
  Head: 'head',
  Feet: 'feet',
} as const;
export type EquipmentSlot = (typeof EquipmentSlot)[keyof typeof EquipmentSlot];

export interface WeaponStats {
  damageDice: number;
  damageSides: number;
  accuracyBonus: number;
}

export interface ArmorStats {
  acBonus: number;
  evBonus: number;
}

export interface Equippable {
  slot: EquipmentSlot;
  weaponStats?: WeaponStats;
  armorStats?: ArmorStats;
}

function parseWeaponStats(raw: unknown, label: string): WeaponStats {
  const p = asObject(raw, label);
  return {
    damageDice: asNumber(p.damageDice, `${label}.damageDice`),
    damageSides: asNumber(p.damageSides, `${label}.damageSides`),
    accuracyBonus: asNumber(p.accuracyBonus, `${label}.accuracyBonus`),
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
  serialize: (v) => structuredClone(v),
  deserialize(raw, label) {
    const p = asObject(raw, label);
    const slot = String(p.slot);
    if (!Object.values(EquipmentSlot).includes(slot as EquipmentSlot)) {
      throw new Error(`${label}.slot is not a supported equipment slot.`);
    }
    return {
      slot: slot as EquipmentSlot,
      weaponStats: p.weaponStats ? parseWeaponStats(p.weaponStats, `${label}.weaponStats`) : undefined,
      armorStats: p.armorStats ? parseArmorStats(p.armorStats, `${label}.armorStats`) : undefined,
    };
  },
};
