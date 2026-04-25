import type { EquipmentSlot } from '@/components/equipment';
import type { Gated } from '@/mechanics/power/range-gating';

export type BaseTypeCategory = 'weapon' | 'armor' | 'shield' | 'accessory';

export interface BaseType extends Gated {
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
  /**
   * Optional power adjustment for properties that can't be priced via
   * stat arithmetic (e.g. unique base-type traits). Defaults to 0.
   * See docs/gamedesign/power-budget.md §1.2.
   */
  powerModifier?: number;
  slot: EquipmentSlot;
  twoHanded?: boolean;
  weight: number;
}

export interface Material extends Gated {
  id: string;
  name: string;
  acMod?: number;
  blockValueMod?: number;
  categories: BaseTypeCategory[];
  damageMod?: number;
  evMod?: number;
  fgColor: string;
  /**
   * Optional power adjustment for material properties that can't be
   * priced via stat arithmetic (e.g. silver → +vs undead, mithril →
   * lightweight). Defaults to 0. See docs/gamedesign/power-budget.md §1.2.
   */
  powerModifier?: number;
  weightMod: number;
}

export function isMaterialCompatible(baseType: BaseType, material: Material): boolean {
  return material.categories.includes(baseType.category)
    && baseType.materials.includes(material.id);
}

export function computeDisplayName(baseType: BaseType, material: Material): string {
  return `${material.name} ${baseType.name}`;
}
