import type { EntityTemplate } from '@/ecs/template';
import { EquipmentSlot } from '@/components';
import { consumable, weapon, armor } from './builders';

export const ITEM_TEMPLATES: EntityTemplate[] = [
  consumable({ id: 'healPotion', glyph: '!', fgColor: '#a0f', name: 'Health Potion',
    effect: { type: 'heal', amount: 8 } }),

  weapon({ id: 'dagger', glyph: '/', fgColor: '#ccc', name: 'Dagger',
    slot: EquipmentSlot.MainHand, damageDice: 1, damageSides: 4, accuracyBonus: 2 }),
  weapon({ id: 'shortSword', glyph: '/', fgColor: '#ddd', name: 'Short Sword',
    slot: EquipmentSlot.MainHand, damageDice: 1, damageSides: 6, accuracyBonus: 0 }),
  weapon({ id: 'longSword', glyph: '/', fgColor: '#fff', name: 'Long Sword',
    slot: EquipmentSlot.MainHand, damageDice: 1, damageSides: 8, accuracyBonus: 0 }),

  armor({ id: 'woodenShield', glyph: ')', fgColor: '#a80', name: 'Wooden Shield',
    slot: EquipmentSlot.OffHand, acBonus: 1, evBonus: 0 }),
  armor({ id: 'ironShield', glyph: ')', fgColor: '#888', name: 'Iron Shield',
    slot: EquipmentSlot.OffHand, acBonus: 2, evBonus: -1 }),

  armor({ id: 'leatherArmor', glyph: '[', fgColor: '#a62', name: 'Leather Armor',
    slot: EquipmentSlot.Body, acBonus: 2, evBonus: 0 }),
  armor({ id: 'chainMail', glyph: '[', fgColor: '#aaa', name: 'Chain Mail',
    slot: EquipmentSlot.Body, acBonus: 4, evBonus: -1 }),

  armor({ id: 'leatherCap', glyph: '^', fgColor: '#a62', name: 'Leather Cap',
    slot: EquipmentSlot.Head, acBonus: 1, evBonus: 0 }),
  armor({ id: 'ironHelm', glyph: '^', fgColor: '#888', name: 'Iron Helm',
    slot: EquipmentSlot.Head, acBonus: 2, evBonus: -1 }),

  armor({ id: 'leatherBoots', glyph: '"', fgColor: '#a62', name: 'Leather Boots',
    slot: EquipmentSlot.Feet, acBonus: 0, evBonus: 1 }),
  armor({ id: 'ironBoots', glyph: '"', fgColor: '#888', name: 'Iron Boots',
    slot: EquipmentSlot.Feet, acBonus: 1, evBonus: 0 }),
];

export const EQUIPMENT_TEMPLATES = ITEM_TEMPLATES.filter(t => t.components?.['equippables']);

export function getItemTemplate(id: string): EntityTemplate | undefined {
  return ITEM_TEMPLATES.find(t => t.name === id);
}
