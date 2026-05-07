import type { ComponentDef } from '@pierre/ecs/component-store';

import { asArray, asNumber, asObject, asString } from '@pierre/ecs/validation';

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
  accuracyFalloffPerTile?: number;
  armorPenFlat: number;
  armorPenPercent: number;
  baseCritChance: number;
  blockBypass: number;
  critMultiplier: number;
  damageBonus: number;
  damageDice: number;
  damageSides: number;
  range?: number;
  twoHanded: boolean;
}

export interface ArmorStats {
  acBonus: number;
  evBonus: number;
}

export interface ShieldStats {
  blockChance: number;
  blockValue: number;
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
  enchantmentIds?: string[];
  enhancement?: number;
  requirements?: EquipRequirements;
  shieldStats?: ShieldStats;
  slot: EquipmentSlot;
  weaponStats?: WeaponStats;
}

export const HandEquipmentSlots = [EquipmentSlot.MainHand, EquipmentSlot.OffHand] as const;
export const RingEquipmentSlots = [EquipmentSlot.Ring1, EquipmentSlot.Ring2] as const;

export function isHandSlot(slot: EquipmentSlot): boolean {
  return slot === EquipmentSlot.MainHand || slot === EquipmentSlot.OffHand;
}

export function isRingSlot(slot: EquipmentSlot): boolean {
  return slot === EquipmentSlot.Ring1 || slot === EquipmentSlot.Ring2;
}

export function isHandEquippable(equippable: Pick<Equippable, 'shieldStats' | 'weaponStats'>): boolean {
  return !!equippable.shieldStats || !!equippable.weaponStats;
}

export function getEquippableSlots(equippable: Equippable): EquipmentSlot[] {
  if (equippable.weaponStats?.twoHanded)
    return [EquipmentSlot.MainHand];
  if (isHandEquippable(equippable))
    return [...HandEquipmentSlots];
  if (isRingSlot(equippable.slot))
    return [...RingEquipmentSlots];
  return [equippable.slot];
}

export function canEquipToSlot(equippable: Equippable, slot: EquipmentSlot): boolean {
  return getEquippableSlots(equippable).includes(slot);
}

function parseEnhancement(raw: unknown, label: string): number | undefined {
  if (raw == null)
    return undefined;
  const value = asNumber(raw, label);
  if (!Number.isInteger(value) || value < 0 || value > 9) {
    throw new Error(`${label} must be an integer from 0 to 9.`);
  }
  return value === 0 ? undefined : value;
}

function parseEnchantmentIds(raw: unknown, label: string): string[] | undefined {
  if (raw == null)
    return undefined;
  const ids = asArray(raw, label).map((value, index) => asString(value, `${label}[${index}]`));
  return ids.length > 0 ? ids : undefined;
}

function parseWeaponStats(raw: unknown, label: string): WeaponStats {
  const p = asObject(raw, label);
  return {
    accuracyBonus: asNumber(p.accuracyBonus, `${label}.accuracyBonus`),
    accuracyFalloffPerTile: p.accuracyFalloffPerTile == null ? undefined : asNumber(p.accuracyFalloffPerTile, `${label}.accuracyFalloffPerTile`),
    armorPenFlat: p.armorPenFlat == null ? 0 : asNumber(p.armorPenFlat, `${label}.armorPenFlat`),
    armorPenPercent: p.armorPenPercent == null ? 0 : asNumber(p.armorPenPercent, `${label}.armorPenPercent`),
    baseCritChance: p.baseCritChance == null ? 0 : asNumber(p.baseCritChance, `${label}.baseCritChance`),
    blockBypass: p.blockBypass == null ? 0 : asNumber(p.blockBypass, `${label}.blockBypass`),
    critMultiplier: p.critMultiplier == null ? 2 : asNumber(p.critMultiplier, `${label}.critMultiplier`),
    damageBonus: p.damageBonus == null ? 0 : asNumber(p.damageBonus, `${label}.damageBonus`),
    damageDice: asNumber(p.damageDice, `${label}.damageDice`),
    damageSides: asNumber(p.damageSides, `${label}.damageSides`),
    range: p.range == null ? undefined : asNumber(p.range, `${label}.range`),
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
    blockChance: asNumber(p.blockChance, `${label}.blockChance`),
    blockValue: asNumber(p.blockValue, `${label}.blockValue`),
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
      enchantmentIds: parseEnchantmentIds(p.enchantmentIds, `${label}.enchantmentIds`),
      enhancement: parseEnhancement(p.enhancement, `${label}.enhancement`),
      requirements: p.requirements ? parseRequirements(p.requirements, `${label}.requirements`) : undefined,
      shieldStats: p.shieldStats ? parseShieldStats(p.shieldStats, `${label}.shieldStats`) : undefined,
      slot: slot as EquipmentSlot,
      weaponStats: p.weaponStats ? parseWeaponStats(p.weaponStats, `${label}.weaponStats`) : undefined,
    };
  },
};
