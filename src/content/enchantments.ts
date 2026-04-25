import type { Enchantment } from '@/types/enchantment';
import type { BaseTypeCategory } from '@/types/material';

const ANY_EQUIPMENT: BaseTypeCategory[] = ['weapon', 'armor', 'shield', 'accessory'];

export const ENCHANTMENTS: Enchantment[] = [
  { id: 'ofStrength', name: 'of Strength', allowedCategories: ANY_EQUIPMENT, attributeBonuses: { str: 1 }, kind: 'boon', placement: 'suffix' },
  { id: 'ofDexterity', name: 'of Dexterity', allowedCategories: ANY_EQUIPMENT, attributeBonuses: { dex: 1 }, kind: 'boon', placement: 'suffix' },
  { id: 'ofIntelligence', name: 'of Intelligence', allowedCategories: ANY_EQUIPMENT, attributeBonuses: { int: 1 }, kind: 'boon', placement: 'suffix' },
  { id: 'ofConstitution', name: 'of Constitution', allowedCategories: ANY_EQUIPMENT, attributeBonuses: { con: 1 }, kind: 'boon', placement: 'suffix' },
  { id: 'ofAgility', name: 'of Agility', allowedCategories: ANY_EQUIPMENT, attributeBonuses: { agi: 1 }, kind: 'boon', placement: 'suffix' },
  { id: 'ofWillpower', name: 'of Willpower', allowedCategories: ANY_EQUIPMENT, attributeBonuses: { wil: 1 }, kind: 'boon', placement: 'suffix' },
  { id: 'ofPerception', name: 'of Perception', allowedCategories: ANY_EQUIPMENT, attributeBonuses: { per: 1 }, kind: 'boon', placement: 'suffix' },
  { id: 'ofLuck', name: 'of Luck', allowedCategories: ANY_EQUIPMENT, attributeBonuses: { lck: 1 }, kind: 'boon', placement: 'suffix' },
  { id: 'vicious', name: 'Vicious', allowedCategories: ['weapon'], kind: 'boon', placement: 'prefix', weaponStatBonuses: { critMultiplier: 0.25 } },
  { id: 'bulky', name: 'Bulky', allowedCategories: ['weapon', 'armor', 'shield'], kind: 'curse', placement: 'prefix', powerModifier: -1, weightMultiplierAdd: 0.5 },
];
