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
