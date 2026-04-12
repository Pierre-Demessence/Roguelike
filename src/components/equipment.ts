import type { ComponentDef } from '@/ecs/component-store';

import { asNumber, asObject } from '@/ecs/validation';

export const EquipmentSlot = {
  Amulet: 'amulet',
  Body: 'body',
  Cloak: 'cloak',
  Feet: 'feet',
  Hands: 'hands',
  Head: 'head',
  MainHand: 'mainHand',
  OffHand: 'offHand',
  Ring1: 'ring1',
  Ring2: 'ring2',
} as const;
export type EquipmentSlot = (typeof EquipmentSlot)[keyof typeof EquipmentSlot];

export interface WeaponStats {
  accuracyBonus: number;
  armorPenFlat: number;
  armorPenPercent: number;
  baseCritChance: number;
  blockBypass: number;
  critMultiplier: number;
  damageBonus: number;
  damageDice: number;
  damageSides: number;
  twoHanded: boolean;
}

export interface ArmorStats {
  acBonus: number;
  evBonus: number;
}

export interface ShieldStats {
  acBonus: number;
  blockChance: number;
  blockValue: number;
  evBonus: number;
  maxBlocksPerTurn: number;
}

export interface EquipRequirements {
  agi?: number;
  dex?: number;
  int?: number;
  str?: number;
}

export interface Equippable {
  armorStats?: ArmorStats;
  requirements?: EquipRequirements;
  shieldStats?: ShieldStats;
  slot: EquipmentSlot;
  weaponStats?: WeaponStats;
}

function parseWeaponStats(raw: unknown, label: string): WeaponStats {
  const p = asObject(raw, label);
  return {
    accuracyBonus: asNumber(p.accuracyBonus, `${label}.accuracyBonus`),
    armorPenFlat: p.armorPenFlat == null ? 0 : asNumber(p.armorPenFlat, `${label}.armorPenFlat`),
    armorPenPercent: p.armorPenPercent == null ? 0 : asNumber(p.armorPenPercent, `${label}.armorPenPercent`),
    baseCritChance: p.baseCritChance == null ? 0 : asNumber(p.baseCritChance, `${label}.baseCritChance`),
    blockBypass: p.blockBypass == null ? 0 : asNumber(p.blockBypass, `${label}.blockBypass`),
    critMultiplier: p.critMultiplier == null ? 2 : asNumber(p.critMultiplier, `${label}.critMultiplier`),
    damageBonus: p.damageBonus == null ? 0 : asNumber(p.damageBonus, `${label}.damageBonus`),
    damageDice: asNumber(p.damageDice, `${label}.damageDice`),
    damageSides: asNumber(p.damageSides, `${label}.damageSides`),
    twoHanded: p.twoHanded == null ? false : !!p.twoHanded,
  };
}

function parseArmorStats(raw: unknown, label: string): ArmorStats {
  const p = asObject(raw, label);
  return {
    acBonus: asNumber(p.acBonus, `${label}.acBonus`),
    evBonus: asNumber(p.evBonus, `${label}.evBonus`),
  };
}

function parseShieldStats(raw: unknown, label: string): ShieldStats {
  const p = asObject(raw, label);
  return {
    acBonus: p.acBonus == null ? 0 : asNumber(p.acBonus, `${label}.acBonus`),
    blockChance: asNumber(p.blockChance, `${label}.blockChance`),
    blockValue: asNumber(p.blockValue, `${label}.blockValue`),
    evBonus: p.evBonus == null ? 0 : asNumber(p.evBonus, `${label}.evBonus`),
    maxBlocksPerTurn: asNumber(p.maxBlocksPerTurn, `${label}.maxBlocksPerTurn`),
  };
}

function parseRequirements(raw: unknown, label: string): EquipRequirements {
  const p = asObject(raw, label);
  const result: EquipRequirements = {};
  if (p.str != null)
    result.str = asNumber(p.str, `${label}.str`);
  if (p.dex != null)
    result.dex = asNumber(p.dex, `${label}.dex`);
  if (p.int != null)
    result.int = asNumber(p.int, `${label}.int`);
  if (p.agi != null)
    result.agi = asNumber(p.agi, `${label}.agi`);
  return result;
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
      requirements: p.requirements ? parseRequirements(p.requirements, `${label}.requirements`) : undefined,
      shieldStats: p.shieldStats ? parseShieldStats(p.shieldStats, `${label}.shieldStats`) : undefined,
      slot: slot as EquipmentSlot,
      weaponStats: p.weaponStats ? parseWeaponStats(p.weaponStats, `${label}.weaponStats`) : undefined,
    };
  },
};
