import type { EquipmentSlot } from '@/components/equipment';

export type BaseTypeCategory = 'weapon' | 'armor' | 'shield' | 'accessory';

export interface BaseType {
  id: string;
  name: string;
  // Armor stats
  acBonus?: number;
  accuracyBonus?: number;
  armorPenFlat?: number;
  baseCritChance?: number;
  blockBypass?: number;
  // Shield stats
  blockChance?: number;
  blockValue?: number;
  category: BaseTypeCategory;
  critMultiplier?: number;
  // Weapon stats
  damageDice?: number;
  damageSides?: number;
  evBonus?: number;
  glyph: string;
  materials: string[];
  maxBlocksPerTurn?: number;
  slot: EquipmentSlot;
  twoHanded?: boolean;
  weight: number;
}

export interface Material {
  id: string;
  name: string;
  acMod?: number;
  blockValueMod?: number;
  categories: BaseTypeCategory[];
  damageMod?: number;
  evMod?: number;
  fgColor: string;
  weightMod: number;
}

export function isMaterialCompatible(baseType: BaseType, material: Material): boolean {
  return material.categories.includes(baseType.category)
    && baseType.materials.includes(material.id);
}

export function computeDisplayName(baseType: BaseType, material: Material): string {
  return `${material.name} ${baseType.name}`;
}
