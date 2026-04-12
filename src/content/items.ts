import type { EntityTemplate } from '@/ecs/template';

import { EquipmentSlot } from '@/components';

import { armor, consumable, shield, weapon } from './builders';
import { content } from './registry';

export const ITEM_TEMPLATES: EntityTemplate[] = [
  consumable({ id: 'healPotion', name: 'Health Potion', effect: { amount: 8, type: 'heal' }, fgColor: '#a0f', glyph: '!' }),

  weapon({ id: 'dagger', name: 'Dagger', accuracyBonus: 2, baseCritChance: 8, critMultiplier: 2, damageDice: 1, damageSides: 4, fgColor: '#ccc', glyph: '/', slot: EquipmentSlot.MainHand }),
  weapon({ id: 'shortSword', name: 'Short Sword', accuracyBonus: 0, baseCritChance: 5, critMultiplier: 2, damageDice: 1, damageSides: 6, fgColor: '#ddd', glyph: '/', slot: EquipmentSlot.MainHand }),
  weapon({ id: 'longSword', name: 'Long Sword', accuracyBonus: 0, baseCritChance: 4, critMultiplier: 2, damageDice: 1, damageSides: 8, fgColor: '#fff', glyph: '/', slot: EquipmentSlot.MainHand }),

  shield({ id: 'woodenShield', name: 'Wooden Shield', acBonus: 1, blockChance: 40, blockValue: 2, fgColor: '#a80', glyph: ')', maxBlocksPerTurn: 2 }),
  shield({ id: 'ironShield', name: 'Iron Shield', acBonus: 2, blockChance: 50, blockValue: 4, evBonus: -1, fgColor: '#888', glyph: ')', maxBlocksPerTurn: 2 }),

  armor({ id: 'leatherArmor', name: 'Leather Armor', acBonus: 2, evBonus: 0, fgColor: '#a62', glyph: '[', slot: EquipmentSlot.Body }),
  armor({ id: 'chainMail', name: 'Chain Mail', acBonus: 4, evBonus: -1, fgColor: '#aaa', glyph: '[', slot: EquipmentSlot.Body }),

  armor({ id: 'leatherCap', name: 'Leather Cap', acBonus: 1, evBonus: 0, fgColor: '#a62', glyph: '^', slot: EquipmentSlot.Head }),
  armor({ id: 'ironHelm', name: 'Iron Helm', acBonus: 2, evBonus: -1, fgColor: '#888', glyph: '^', slot: EquipmentSlot.Head }),

  armor({ id: 'leatherBoots', name: 'Leather Boots', acBonus: 0, evBonus: 1, fgColor: '#a62', glyph: '"', slot: EquipmentSlot.Feet }),
  armor({ id: 'ironBoots', name: 'Iron Boots', acBonus: 1, evBonus: 0, fgColor: '#888', glyph: '"', slot: EquipmentSlot.Feet }),
];

content.registerItems(ITEM_TEMPLATES);
if (import.meta.hot) {
  import.meta.hot.accept();
}
