import type { BaseType } from '@/types/material';

import { EquipmentSlot } from '@/components/equipment';

export const BASE_TYPES: BaseType[] = [
  // --- Weapons (1H) ---
  { id: 'dagger', name: 'Dagger', accuracyBonus: 2, baseCritChance: 8, blockBypass: 30, category: 'weapon', critMultiplier: 1.5, damageDice: 1, damageSides: 4, glyph: '/', materials: ['iron', 'steel', 'bone'], slot: EquipmentSlot.MainHand },
  { id: 'longSword', name: 'Long Sword', accuracyBonus: 0, baseCritChance: 5, category: 'weapon', critMultiplier: 2, damageDice: 1, damageSides: 6, glyph: '/', materials: ['iron', 'steel'], slot: EquipmentSlot.MainHand },
  { id: 'warAxe', name: 'War Axe', accuracyBonus: 0, baseCritChance: 3, category: 'weapon', critMultiplier: 2.5, damageDice: 1, damageSides: 8, glyph: '/', materials: ['iron', 'steel'], slot: EquipmentSlot.MainHand },
  { id: 'club', name: 'Club', accuracyBonus: 0, baseCritChance: 3, category: 'weapon', critMultiplier: 2, damageDice: 1, damageSides: 6, glyph: '/', materials: ['wood', 'bone'], slot: EquipmentSlot.MainHand },
  { id: 'mace', name: 'Mace', accuracyBonus: 0, armorPenFlat: 2, baseCritChance: 3, category: 'weapon', critMultiplier: 2, damageDice: 1, damageSides: 6, glyph: '/', materials: ['iron', 'steel'], slot: EquipmentSlot.MainHand },

  // --- Weapons (2H) ---
  { id: 'greatsword', name: 'Greatsword', accuracyBonus: -1, baseCritChance: 4, category: 'weapon', critMultiplier: 2, damageDice: 2, damageSides: 6, glyph: '/', materials: ['iron', 'steel'], slot: EquipmentSlot.MainHand, twoHanded: true },
  { id: 'battleaxe', name: 'Battleaxe', accuracyBonus: -2, baseCritChance: 5, category: 'weapon', critMultiplier: 3, damageDice: 1, damageSides: 12, glyph: '/', materials: ['iron', 'steel'], slot: EquipmentSlot.MainHand, twoHanded: true },
  { id: 'greatMace', name: 'Great Mace', accuracyBonus: -1, armorPenFlat: 3, baseCritChance: 3, category: 'weapon', critMultiplier: 2, damageDice: 2, damageSides: 4, glyph: '/', materials: ['iron', 'steel'], slot: EquipmentSlot.MainHand, twoHanded: true },

  // --- Shields ---
  { id: 'buckler', name: 'Buckler', blockChance: 40, blockValue: 2, category: 'shield', glyph: ')', materials: ['wood', 'iron', 'steel'], maxBlocksPerTurn: 1, slot: EquipmentSlot.OffHand },
  { id: 'kiteShield', name: 'Kite Shield', blockChance: 30, blockValue: 4, category: 'shield', glyph: ')', materials: ['wood', 'iron', 'steel'], maxBlocksPerTurn: 2, slot: EquipmentSlot.OffHand },
  { id: 'towerShield', name: 'Tower Shield', blockChance: 20, blockValue: 8, category: 'shield', glyph: ')', materials: ['wood', 'iron', 'steel'], maxBlocksPerTurn: 3, slot: EquipmentSlot.OffHand },

  // --- Body Armor ---
  { id: 'robe', name: 'Robe', acBonus: 1, category: 'armor', evBonus: 0, glyph: '[', materials: ['cloth'], slot: EquipmentSlot.Body },
  { id: 'armor', name: 'Armor', acBonus: 4, category: 'armor', evBonus: -1, glyph: '[', materials: ['wood', 'leather', 'iron', 'steel'], slot: EquipmentSlot.Body },

  // --- Head ---
  { id: 'hat', name: 'Hat', acBonus: 0, category: 'armor', evBonus: 0, glyph: '^', materials: ['cloth'], slot: EquipmentSlot.Head },
  { id: 'helmet', name: 'Helmet', acBonus: 2, category: 'armor', evBonus: -1, glyph: '^', materials: ['wood', 'leather', 'iron', 'steel', 'bone'], slot: EquipmentSlot.Head },

  // --- Feet ---
  { id: 'boots', name: 'Boots', acBonus: 0, category: 'armor', evBonus: 1, glyph: '"', materials: ['leather'], slot: EquipmentSlot.Feet },
  { id: 'greaves', name: 'Greaves', acBonus: 1, category: 'armor', evBonus: 0, glyph: '"', materials: ['iron', 'steel'], slot: EquipmentSlot.Feet },

  // --- Cloak ---
  { id: 'cloak', name: 'Cloak', acBonus: 0, category: 'armor', evBonus: 0, glyph: '(', materials: ['cloth'], slot: EquipmentSlot.Cloak },

  // --- Hands ---
  { id: 'gloves', name: 'Gloves', acBonus: 0, category: 'armor', evBonus: 0, glyph: '{', materials: ['cloth', 'leather'], slot: EquipmentSlot.Hands },
  { id: 'gauntlets', name: 'Gauntlets', acBonus: 1, category: 'armor', evBonus: 0, glyph: '{', materials: ['iron', 'steel'], slot: EquipmentSlot.Hands },

  // --- Accessories ---
  { id: 'ring', name: 'Ring', acBonus: 0, category: 'accessory', evBonus: 0, glyph: '=', materials: ['iron'], slot: EquipmentSlot.Ring1 },
  { id: 'amulet', name: 'Amulet', acBonus: 0, category: 'accessory', evBonus: 0, glyph: '"', materials: ['iron'], slot: EquipmentSlot.Amulet },
];
