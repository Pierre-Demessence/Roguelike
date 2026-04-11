import type { EntityTemplate } from '@/ecs/template';

import { EquipmentSlot } from '@/components';

import { armor, consumable, weapon } from './builders';

export const ITEM_TEMPLATES: EntityTemplate[] = [
  consumable({ id: 'healPotion', name: 'Health Potion', effect: { amount: 8, type: 'heal' }, fgColor: '#a0f', glyph: '!' }),

  weapon({ id: 'dagger', name: 'Dagger', accuracyBonus: 2, damageDice: 1, damageSides: 4, fgColor: '#ccc', glyph: '/', slot: EquipmentSlot.MainHand }),
  weapon({ id: 'shortSword', name: 'Short Sword', accuracyBonus: 0, damageDice: 1, damageSides: 6, fgColor: '#ddd', glyph: '/', slot: EquipmentSlot.MainHand }),
  weapon({ id: 'longSword', name: 'Long Sword', accuracyBonus: 0, damageDice: 1, damageSides: 8, fgColor: '#fff', glyph: '/', slot: EquipmentSlot.MainHand }),

  armor({ id: 'woodenShield', name: 'Wooden Shield', acBonus: 1, evBonus: 0, fgColor: '#a80', glyph: ')', slot: EquipmentSlot.OffHand }),
  armor({ id: 'ironShield', name: 'Iron Shield', acBonus: 2, evBonus: -1, fgColor: '#888', glyph: ')', slot: EquipmentSlot.OffHand }),

  armor({ id: 'leatherArmor', name: 'Leather Armor', acBonus: 2, evBonus: 0, fgColor: '#a62', glyph: '[', slot: EquipmentSlot.Body }),
  armor({ id: 'chainMail', name: 'Chain Mail', acBonus: 4, evBonus: -1, fgColor: '#aaa', glyph: '[', slot: EquipmentSlot.Body }),

  armor({ id: 'leatherCap', name: 'Leather Cap', acBonus: 1, evBonus: 0, fgColor: '#a62', glyph: '^', slot: EquipmentSlot.Head }),
  armor({ id: 'ironHelm', name: 'Iron Helm', acBonus: 2, evBonus: -1, fgColor: '#888', glyph: '^', slot: EquipmentSlot.Head }),

  armor({ id: 'leatherBoots', name: 'Leather Boots', acBonus: 0, evBonus: 1, fgColor: '#a62', glyph: '"', slot: EquipmentSlot.Feet }),
  armor({ id: 'ironBoots', name: 'Iron Boots', acBonus: 1, evBonus: 0, fgColor: '#888', glyph: '"', slot: EquipmentSlot.Feet }),
];

export const EQUIPMENT_TEMPLATES = ITEM_TEMPLATES.filter(t => t.components?.equippables);

export function getItemTemplate(id: string): EntityTemplate | undefined {
  return ITEM_TEMPLATES.find(t => t.name === id);
}
