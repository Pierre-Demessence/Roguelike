import type { EquipmentSlot } from '@/components/equipment';
import type { Gated } from '@/mechanics/power/range-gating';
import type { BaseTypeTag, MaterialCompatibilityTag } from '@/types/item-tags';

export type BaseTypeCategory = 'weapon' | 'armor' | 'shield' | 'accessory';

export interface BaseType extends Gated {
  id: string;
  name: string;
  // Armor stats
  acBonus?: number;
  accuracyBonus?: number;
  // Weapon stats
  accuracyFalloffPerTile?: number;
  allowedMaterialIds?: string[];
  armorPenFlat?: number;
  baseCritChance?: number;
  blockBypass?: number;
  // Shield stats
  blockChance?: number;
  blockedMaterialIds?: string[];
  blockValue?: number;
  category: BaseTypeCategory;
  critMultiplier?: number;
  damageDice?: number;
  damageSides?: number;
  evBonus?: number;
  glyph: string;
  materialTags: MaterialCompatibilityTag[];
  maxBlocksPerTurn?: number;
  /**
   * Optional power adjustment for properties that can't be priced via
   * stat arithmetic (e.g. unique base-type traits). Defaults to 0.
   * See docs/gamedesign/power-budget.md §1.2.
   */
  powerModifier?: number;
  range?: number;
  slot: EquipmentSlot;
  tags: BaseTypeTag[];
  twoHanded?: boolean;
  weight: number;
}

export interface Material extends Gated {
  id: string;
  name: string;
  acMod?: number;
  /**
   * Marks the plain material of its family (cloth, leather, iron). An item's
   * premium is its `P` above the same base type in its baseline material.
   */
  baseline?: true;
  blockValueMod?: number;
  compatibleBaseTags: MaterialCompatibilityTag[];
  damageMod?: number;
  evMod?: number;
  fgColor: string;
  /**
   * Optional power adjustment for material properties that can't be
   * priced via stat arithmetic (e.g. silver → +vs undead, mithril →
   * lightweight). Defaults to 0. See docs/gamedesign/power-budget.md §1.2.
   */
  powerModifier?: number;
  tags: BaseTypeTag[];
  weightMod: number;
}

export function isMaterialCompatible(baseType: BaseType, material: Material): boolean {
  if (baseType.blockedMaterialIds?.includes(material.id))
    return false;
  if (baseType.allowedMaterialIds?.includes(material.id))
    return true;
  return baseType.materialTags.some(tag => material.compatibleBaseTags.includes(tag));
}

export function effectiveItemTags(baseType: BaseType, material: Material): readonly BaseTypeTag[] {
  return [...baseType.tags, ...material.tags];
}

export function computeDisplayName(baseType: BaseType, material: Material): string {
  return `${material.name} ${baseType.name}`;
}
