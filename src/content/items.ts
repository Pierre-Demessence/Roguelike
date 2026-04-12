import type { EntityTemplate } from '@/ecs/template';

import { EquipmentSlot } from '@/components';

import { armor, consumable, shield, weapon } from './builders';
import { content } from './registry';

export const ITEM_TEMPLATES: EntityTemplate[] = [
  consumable({ id: 'healPotion', name: 'Health Potion', effect: { amount: 8, type: 'heal' }, fgColor: '#a0f', glyph: '!' }),

  // --- One-handed weapons ---
  weapon({ id: 'dagger', name: 'Dagger', accuracyBonus: 2, baseCritChance: 8, critMultiplier: 2, damageDice: 1, damageSides: 4, fgColor: '#ccc', glyph: '/', slot: EquipmentSlot.MainHand }),
  weapon({ id: 'shortSword', name: 'Short Sword', accuracyBonus: 0, baseCritChance: 5, critMultiplier: 2, damageDice: 1, damageSides: 6, fgColor: '#ddd', glyph: '/', slot: EquipmentSlot.MainHand }),
  weapon({ id: 'longSword', name: 'Long Sword', accuracyBonus: 0, baseCritChance: 4, critMultiplier: 2, damageDice: 1, damageSides: 8, fgColor: '#fff', glyph: '/', slot: EquipmentSlot.MainHand }),

  // --- Two-handed weapons ---
  weapon({ id: 'greatsword', name: 'Greatsword', accuracyBonus: -1, baseCritChance: 3, critMultiplier: 2, damageDice: 2, damageSides: 6, fgColor: '#eee', glyph: '/', requirements: { str: 13 }, slot: EquipmentSlot.MainHand, twoHanded: true }),
  weapon({ id: 'greataxe', name: 'Greataxe', accuracyBonus: -2, baseCritChance: 5, critMultiplier: 3, damageDice: 1, damageSides: 12, fgColor: '#daa', glyph: '/', requirements: { str: 14 }, slot: EquipmentSlot.MainHand, twoHanded: true }),

  // --- Off-hand weapons (for dual wield) ---
  weapon({ id: 'offHandDagger', name: 'Off-hand Dagger', accuracyBonus: 1, baseCritChance: 8, critMultiplier: 2, damageDice: 1, damageSides: 4, fgColor: '#ccc', glyph: '/', slot: EquipmentSlot.OffHand }),

  // --- Shields ---
  shield({ id: 'woodenShield', name: 'Wooden Shield', acBonus: 1, blockChance: 40, blockValue: 2, fgColor: '#a80', glyph: ')', maxBlocksPerTurn: 2 }),
  shield({ id: 'ironShield', name: 'Iron Shield', acBonus: 2, blockChance: 50, blockValue: 4, evBonus: -1, fgColor: '#888', glyph: ')', maxBlocksPerTurn: 2 }),

  // --- Body armor ---
  armor({ id: 'leatherArmor', name: 'Leather Armor', acBonus: 2, evBonus: 0, fgColor: '#a62', glyph: '[', slot: EquipmentSlot.Body }),
  armor({ id: 'chainMail', name: 'Chain Mail', acBonus: 4, evBonus: -1, fgColor: '#aaa', glyph: '[', requirements: { str: 12 }, slot: EquipmentSlot.Body }),

  // --- Head ---
  armor({ id: 'leatherCap', name: 'Leather Cap', acBonus: 1, evBonus: 0, fgColor: '#a62', glyph: '^', slot: EquipmentSlot.Head }),
  armor({ id: 'ironHelm', name: 'Iron Helm', acBonus: 2, evBonus: -1, fgColor: '#888', glyph: '^', slot: EquipmentSlot.Head }),

  // --- Feet ---
  armor({ id: 'leatherBoots', name: 'Leather Boots', acBonus: 0, evBonus: 1, fgColor: '#a62', glyph: '"', slot: EquipmentSlot.Feet }),
  armor({ id: 'ironBoots', name: 'Iron Boots', acBonus: 1, evBonus: 0, fgColor: '#888', glyph: '"', slot: EquipmentSlot.Feet }),

  // --- Hands (deferred) ---
  // armor({ id: 'leatherGloves', name: 'Leather Gloves', acBonus: 0, evBonus: 0, fgColor: '#a62', glyph: '{', slot: EquipmentSlot.Hands }),
  // armor({ id: 'chainGauntlets', name: 'Chain Gauntlets', acBonus: 1, evBonus: 0, fgColor: '#888', glyph: '{', slot: EquipmentSlot.Hands }),

  // --- Cloak ---
  armor({ id: 'travelCloak', name: 'Travel Cloak', acBonus: 0, evBonus: 1, fgColor: '#668', glyph: '(', slot: EquipmentSlot.Cloak }),

  // --- Accessories (placeholder — no stat bonuses until enchantment system) ---
  armor({ id: 'ironRing', name: 'Iron Ring', acBonus: 0, evBonus: 0, fgColor: '#888', glyph: '=', slot: EquipmentSlot.Ring1 }),
  armor({ id: 'copperRing', name: 'Copper Ring', acBonus: 0, evBonus: 0, fgColor: '#b74', glyph: '=', slot: EquipmentSlot.Ring2 }),
  armor({ id: 'boneAmulet', name: 'Bone Amulet', acBonus: 0, evBonus: 0, fgColor: '#dda', glyph: '"', slot: EquipmentSlot.Amulet }),
];

content.registerItems(ITEM_TEMPLATES);
if (import.meta.hot) {
  import.meta.hot.accept();
}
