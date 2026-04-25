import type { BaseTypeCategory } from './material';
import type { ArmorStats, EquipmentSlot, ShieldStats, WeaponStats } from '@/components/equipment';
import type { Attributes } from '@/components/fighter';
import type { Gated } from '@/mechanics/power/range-gating';

export type EnchantmentPlacement = 'prefix' | 'suffix';
export type EnchantmentKind = 'boon' | 'curse';

export interface Enchantment extends Gated {
  id: string;
  name: string;
  allowedBaseTypeIds?: string[];
  allowedCategories?: BaseTypeCategory[];
  allowedSlots?: EquipmentSlot[];
  armorStatBonuses?: Partial<ArmorStats>;
  attributeBonuses?: Partial<Attributes>;
  kind: EnchantmentKind;
  placement: EnchantmentPlacement;
  powerModifier?: number;
  shieldStatBonuses?: Partial<ShieldStats>;
  weaponStatBonuses?: Partial<Omit<WeaponStats, 'twoHanded'>>;
  weightFlatAdd?: number;
  weightMultiplierAdd?: number;
}
