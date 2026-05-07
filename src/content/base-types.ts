import type { BaseType } from '@/types/material';

import { EquipmentSlot } from '@/components/equipment';
import { MaterialCompatibilityTag as MaterialTag, BaseTypeTag as Tag } from '@/types/item-tags';

export const BASE_TYPES: BaseType[] = [
  // --- Weapons (1H) ---
  { id: 'dagger', name: 'Dagger', accuracyBonus: 2, baseCritChance: 8, blockBypass: 30, category: 'weapon', critMultiplier: 1.5, damageDice: 1, damageSides: 4, glyph: '/', materialTags: [MaterialTag.WeaponShortBlade], slot: EquipmentSlot.MainHand, tags: [Tag.WeaponBlade, Tag.WeaponShortBlade, Tag.WeaponFinesse, Tag.WeaponOneHanded], weight: 2 },
  { id: 'longSword', name: 'Long Sword', accuracyBonus: 0, baseCritChance: 5, category: 'weapon', critMultiplier: 2, damageDice: 1, damageSides: 6, glyph: '/', materialTags: [MaterialTag.WeaponLongBlade], slot: EquipmentSlot.MainHand, tags: [Tag.WeaponBlade, Tag.WeaponSword, Tag.WeaponLongBlade, Tag.WeaponOneHanded], weight: 4 },
  { id: 'warAxe', name: 'War Axe', accuracyBonus: 0, baseCritChance: 3, category: 'weapon', critMultiplier: 2.5, damageDice: 1, damageSides: 8, glyph: '/', materialTags: [MaterialTag.WeaponAxe], slot: EquipmentSlot.MainHand, tags: [Tag.WeaponAxe, Tag.WeaponOneHanded], weight: 5 },
  { id: 'club', name: 'Club', accuracyBonus: 0, baseCritChance: 3, category: 'weapon', critMultiplier: 2, damageDice: 1, damageSides: 6, glyph: '/', materialTags: [MaterialTag.WeaponClub], maxD: 5, minD: 0, slot: EquipmentSlot.MainHand, tags: [Tag.WeaponBlunt, Tag.WeaponClub, Tag.WeaponOneHanded], weight: 3 },
  { id: 'mace', name: 'Mace', accuracyBonus: 0, armorPenFlat: 2, baseCritChance: 3, category: 'weapon', critMultiplier: 2, damageDice: 1, damageSides: 6, glyph: '/', materialTags: [MaterialTag.WeaponMace], slot: EquipmentSlot.MainHand, tags: [Tag.WeaponBlunt, Tag.WeaponMace, Tag.WeaponOneHanded], weight: 5 },
  { id: 'trident', name: 'Trident', accuracyBonus: 0, baseCritChance: 5, category: 'weapon', critMultiplier: 2, damageDice: 1, damageSides: 6, glyph: '/', materialTags: [MaterialTag.WeaponMace], slot: EquipmentSlot.MainHand, tags: [Tag.WeaponPolearm, Tag.WeaponOneHanded], weight: 5 },
  { id: 'spear', name: 'Spear', accuracyBonus: 0, baseCritChance: 5, category: 'weapon', critMultiplier: 2, damageDice: 1, damageSides: 6, glyph: '/', materialTags: [MaterialTag.WeaponMace], slot: EquipmentSlot.MainHand, tags: [Tag.WeaponPolearm, Tag.WeaponOneHanded], weight: 5 },

  // --- Weapons (Ranged, 1H) ---
  { id: 'handCrossbow', name: 'Hand Crossbow', accuracyBonus: 0, accuracyFalloffPerTile: 5, baseCritChance: 5, category: 'weapon', critMultiplier: 2, damageDice: 1, damageSides: 6, glyph: '}', materialTags: [MaterialTag.WeaponClub], range: 6, slot: EquipmentSlot.MainHand, tags: [Tag.WeaponRanged, Tag.WeaponOneHanded], weight: 4 },

  // --- Weapons (2H) ---
  { id: 'greatsword', name: 'Greatsword', accuracyBonus: -1, baseCritChance: 4, category: 'weapon', critMultiplier: 2, damageDice: 2, damageSides: 6, glyph: '/', materialTags: [MaterialTag.WeaponLongBlade], slot: EquipmentSlot.MainHand, tags: [Tag.WeaponBlade, Tag.WeaponSword, Tag.WeaponLongBlade, Tag.WeaponTwoHanded], twoHanded: true, weight: 8 },
  { id: 'battleaxe', name: 'Battleaxe', accuracyBonus: -2, baseCritChance: 5, category: 'weapon', critMultiplier: 3, damageDice: 1, damageSides: 12, glyph: '/', materialTags: [MaterialTag.WeaponAxe], slot: EquipmentSlot.MainHand, tags: [Tag.WeaponAxe, Tag.WeaponTwoHanded], twoHanded: true, weight: 9 },
  { id: 'greatMace', name: 'Great Mace', accuracyBonus: -1, armorPenFlat: 3, baseCritChance: 3, category: 'weapon', critMultiplier: 2, damageDice: 2, damageSides: 4, glyph: '/', materialTags: [MaterialTag.WeaponMace], slot: EquipmentSlot.MainHand, tags: [Tag.WeaponBlunt, Tag.WeaponMace, Tag.WeaponTwoHanded], twoHanded: true, weight: 10 },
  { id: 'scythe', name: 'Scythe', accuracyBonus: -2, category: 'weapon', critMultiplier: 3, damageDice: 2, damageSides: 8, glyph: '/', materialTags: [MaterialTag.WeaponLongBlade], slot: EquipmentSlot.MainHand, tags: [Tag.WeaponBlunt, Tag.WeaponMace, Tag.WeaponTwoHanded], twoHanded: true, weight: 10 },
  { id: 'halberd', name: 'Halberd', accuracyBonus: -2, category: 'weapon', critMultiplier: 3, damageDice: 2, damageSides: 8, glyph: '/', materialTags: [MaterialTag.WeaponLongBlade], slot: EquipmentSlot.MainHand, tags: [Tag.WeaponBlunt, Tag.WeaponMace, Tag.WeaponTwoHanded], twoHanded: true, weight: 10 },

  // --- Shields ---
  { id: 'buckler', name: 'Buckler', blockChance: 40, blockValue: 2, category: 'shield', glyph: ')', materialTags: [MaterialTag.ShieldRigid], maxBlocksPerTurn: 1, slot: EquipmentSlot.OffHand, tags: [Tag.ShieldLight], weight: 3 },
  { id: 'kiteShield', name: 'Kite Shield', blockChance: 30, blockValue: 4, category: 'shield', glyph: ')', materialTags: [MaterialTag.ShieldRigid], maxBlocksPerTurn: 2, slot: EquipmentSlot.OffHand, tags: [Tag.ShieldHeavy], weight: 6 },
  { id: 'towerShield', name: 'Tower Shield', blockChance: 20, blockValue: 8, category: 'shield', glyph: ')', materialTags: [MaterialTag.ShieldRigid], maxBlocksPerTurn: 3, slot: EquipmentSlot.OffHand, tags: [Tag.ShieldHeavy], weight: 12 },

  // --- Body Armor ---
  { id: 'robe', name: 'Robe', acBonus: 1, category: 'armor', evBonus: 0, glyph: '[', materialTags: [MaterialTag.ArmorLight], slot: EquipmentSlot.Body, tags: [Tag.ArmorBody], weight: 3 },
  { id: 'armor', name: 'Armor', acBonus: 4, category: 'armor', evBonus: -1, glyph: '[', materialTags: [MaterialTag.ArmorMedium, MaterialTag.ArmorHeavy], slot: EquipmentSlot.Body, tags: [Tag.ArmorBody], weight: 10 },

  // --- Head ---
  { id: 'hat', name: 'Hat', acBonus: 0, category: 'armor', evBonus: 0, glyph: '^', materialTags: [MaterialTag.ArmorLight], slot: EquipmentSlot.Head, tags: [Tag.ArmorHead], weight: 1 },
  { id: 'helmet', name: 'Helmet', acBonus: 2, category: 'armor', evBonus: -1, glyph: '^', materialTags: [MaterialTag.ArmorMedium, MaterialTag.ArmorHeavy], slot: EquipmentSlot.Head, tags: [Tag.ArmorHead], weight: 4 },

  // --- Feet ---
  { id: 'boots', name: 'Boots', acBonus: 0, category: 'armor', evBonus: 1, glyph: '"', materialTags: [MaterialTag.ArmorMedium], slot: EquipmentSlot.Feet, tags: [Tag.ArmorFeet], weight: 2 },
  { id: 'greaves', name: 'Greaves', acBonus: 1, category: 'armor', evBonus: 0, glyph: '"', materialTags: [MaterialTag.ArmorHeavy], slot: EquipmentSlot.Feet, tags: [Tag.ArmorFeet], weight: 4 },

  // --- Cloak ---
  { id: 'cloak', name: 'Cloak', acBonus: 0, category: 'armor', evBonus: 0, glyph: '(', materialTags: [MaterialTag.ArmorLight], slot: EquipmentSlot.Cloak, tags: [Tag.ArmorCloak], weight: 2 },

  // --- Hands ---
  { id: 'gloves', name: 'Gloves', acBonus: 0, category: 'armor', evBonus: 0, glyph: '{', materialTags: [MaterialTag.ArmorLight, MaterialTag.ArmorMedium], slot: EquipmentSlot.Hands, tags: [Tag.ArmorHands], weight: 1 },
  { id: 'gauntlets', name: 'Gauntlets', acBonus: 1, category: 'armor', evBonus: 0, glyph: '{', materialTags: [MaterialTag.ArmorHeavy], slot: EquipmentSlot.Hands, tags: [Tag.ArmorHands], weight: 3 },

  // --- Accessories ---
  { id: 'ring', name: 'Ring', acBonus: 0, category: 'accessory', evBonus: 0, glyph: '=', materialTags: [MaterialTag.AccessoryJewelry], slot: EquipmentSlot.Ring1, tags: [Tag.AccessoryRing, Tag.AccessoryJewelry], weight: 0 },
  { id: 'amulet', name: 'Amulet', acBonus: 0, category: 'accessory', evBonus: 0, glyph: '"', materialTags: [MaterialTag.AccessoryJewelry], slot: EquipmentSlot.Amulet, tags: [Tag.AccessoryAmulet, Tag.AccessoryJewelry], weight: 0 },
];
