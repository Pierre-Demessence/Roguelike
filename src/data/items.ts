import type { ItemTemplate } from '../types';
import { EquipmentSlot } from '../components';

export const ITEM_TEMPLATES: ItemTemplate[] = [
  // Consumables
  { id: 'healPotion', glyph: '!', fgColor: '#a0f', name: 'Health Potion',
    item: { effect: { type: 'heal', amount: 8 } } },

  // Weapons (Main Hand)
  { id: 'dagger', glyph: '/', fgColor: '#ccc', name: 'Dagger',
    equippable: { slot: EquipmentSlot.MainHand, weaponStats: { damageDice: 1, damageSides: 4, accuracyBonus: 2 } } },
  { id: 'shortSword', glyph: '/', fgColor: '#ddd', name: 'Short Sword',
    equippable: { slot: EquipmentSlot.MainHand, weaponStats: { damageDice: 1, damageSides: 6, accuracyBonus: 0 } } },
  { id: 'longSword', glyph: '/', fgColor: '#fff', name: 'Long Sword',
    equippable: { slot: EquipmentSlot.MainHand, weaponStats: { damageDice: 1, damageSides: 8, accuracyBonus: 0 } } },

  // Shields (Off Hand)
  { id: 'woodenShield', glyph: ')', fgColor: '#a80', name: 'Wooden Shield',
    equippable: { slot: EquipmentSlot.OffHand, armorStats: { acBonus: 1, evBonus: 0 } } },
  { id: 'ironShield', glyph: ')', fgColor: '#888', name: 'Iron Shield',
    equippable: { slot: EquipmentSlot.OffHand, armorStats: { acBonus: 2, evBonus: -1 } } },

  // Body Armor
  { id: 'leatherArmor', glyph: '[', fgColor: '#a62', name: 'Leather Armor',
    equippable: { slot: EquipmentSlot.Body, armorStats: { acBonus: 2, evBonus: 0 } } },
  { id: 'chainMail', glyph: '[', fgColor: '#aaa', name: 'Chain Mail',
    equippable: { slot: EquipmentSlot.Body, armorStats: { acBonus: 4, evBonus: -1 } } },

  // Head
  { id: 'leatherCap', glyph: '^', fgColor: '#a62', name: 'Leather Cap',
    equippable: { slot: EquipmentSlot.Head, armorStats: { acBonus: 1, evBonus: 0 } } },
  { id: 'ironHelm', glyph: '^', fgColor: '#888', name: 'Iron Helm',
    equippable: { slot: EquipmentSlot.Head, armorStats: { acBonus: 2, evBonus: -1 } } },

  // Boots
  { id: 'leatherBoots', glyph: '"', fgColor: '#a62', name: 'Leather Boots',
    equippable: { slot: EquipmentSlot.Feet, armorStats: { acBonus: 0, evBonus: 1 } } },
  { id: 'ironBoots', glyph: '"', fgColor: '#888', name: 'Iron Boots',
    equippable: { slot: EquipmentSlot.Feet, armorStats: { acBonus: 1, evBonus: 0 } } },
];

export const EQUIPMENT_TEMPLATES = ITEM_TEMPLATES.filter(t => t.equippable);

export function getItemTemplate(id: string): ItemTemplate | undefined {
  return ITEM_TEMPLATES.find(t => t.id === id);
}
