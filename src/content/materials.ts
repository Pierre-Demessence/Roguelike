import type { Material } from '@/types/material';

import { MaterialCompatibilityTag as MaterialTag, BaseTypeTag as Tag } from '@/types/item-tags';

export const MATERIALS: Material[] = [
  // ----- ----- ----- ----- -----
  // Light materials
  { id: 'tattered-cloth', name: 'Tattered Cloth', acMod: -1, compatibleBaseTags: [MaterialTag.ArmorLight], evMod: 0, fgColor: '#ccf', tags: [Tag.ArmorLight, Tag.MaterialCloth], weightMod: 0.25 },

  // Baseline, above is worse ↑
  { id: 'cloth', name: 'Cloth', baseline: true, compatibleBaseTags: [MaterialTag.ArmorLight], fgColor: '#ccf', tags: [Tag.ArmorLight, Tag.MaterialCloth], weightMod: 0.3 },
  // Baseline, below is better ↓

  { id: 'silk', name: 'Silk', acMod: 1, compatibleBaseTags: [MaterialTag.ArmorLight], evMod: 2, fgColor: '#ccf', tags: [Tag.ArmorLight, Tag.MaterialCloth], weightMod: 0.2 },
  { id: 'spider-silk', name: 'Spider Silk', acMod: 2, compatibleBaseTags: [MaterialTag.ArmorLight], evMod: 2, fgColor: '#ccf', tags: [Tag.ArmorLight, Tag.MaterialCloth], weightMod: 0.15 },
  { id: 'elven-weave', name: 'Elven Weave', acMod: 2, compatibleBaseTags: [MaterialTag.ArmorLight], evMod: 3, fgColor: '#ccf', tags: [Tag.ArmorLight, Tag.MaterialCloth], weightMod: 0.15 },
  { id: 'aetherweave', name: 'Aetherweave', acMod: 3, compatibleBaseTags: [MaterialTag.ArmorLight], evMod: 3, fgColor: '#ccf', tags: [Tag.ArmorLight, Tag.MaterialCloth], weightMod: 0.1 },

  // ----- ----- ----- ----- -----
  // Medium materials
  { id: 'hide', name: 'Hide', acMod: -1, compatibleBaseTags: [MaterialTag.ArmorMedium], evMod: 0, fgColor: '#a62', tags: [Tag.ArmorMedium, Tag.MaterialLeather, Tag.MaterialOrganic], weightMod: 0.7 },

  // Baseline, above is worse ↑
  { id: 'leather', name: 'Leather', baseline: true, compatibleBaseTags: [MaterialTag.ArmorMedium], fgColor: '#a62', tags: [Tag.ArmorMedium, Tag.MaterialLeather], weightMod: 0.6 },
  // Baseline, below is better ↓

  { id: 'hardened-leather', name: 'Hardened Leather', acMod: 1, compatibleBaseTags: [MaterialTag.ArmorMedium], evMod: -1, fgColor: '#a62', tags: [Tag.ArmorMedium, Tag.MaterialLeather], weightMod: 0.7 },
  { id: 'studded-leather', name: 'Studded Leather', acMod: 1, compatibleBaseTags: [MaterialTag.ArmorMedium], evMod: 0, fgColor: '#a62', tags: [Tag.ArmorMedium, Tag.MaterialLeather], weightMod: 0.75 },
  { id: 'reinforced-leather', name: 'Reinforced Leather', acMod: 2, compatibleBaseTags: [MaterialTag.ArmorMedium], evMod: -1, fgColor: '#a62', tags: [Tag.ArmorMedium, Tag.MaterialLeather], weightMod: 0.8 },
  { id: 'scale', name: 'Scale', acMod: 2, compatibleBaseTags: [MaterialTag.ArmorMedium], evMod: -1, fgColor: '#a62', tags: [Tag.ArmorMedium, Tag.MaterialOrganic], weightMod: 0.9 },
  { id: 'drakescale', name: 'Drake Scale', acMod: 4, compatibleBaseTags: [MaterialTag.ArmorMedium], evMod: -2, fgColor: '#a62', tags: [Tag.ArmorMedium, Tag.MaterialOrganic], weightMod: 0.85 },

  // ----- ----- ----- ----- -----
  // Heavy materials
  { id: 'wood', name: 'Wood', compatibleBaseTags: [MaterialTag.WeaponClub, MaterialTag.ArmorHeavy, MaterialTag.ShieldRigid], damageMod: -1, evMod: -1, fgColor: '#a86', tags: [Tag.ArmorHeavy, Tag.MaterialWood], weightMod: 0.7 },
  { id: 'bone', name: 'Bone', compatibleBaseTags: [MaterialTag.WeaponShortBlade, MaterialTag.WeaponClub, MaterialTag.ArmorHeavy], damageMod: -1, fgColor: '#edc', tags: [Tag.ArmorHeavy, Tag.MaterialOrganic], weightMod: 0.9 },
  { id: 'copper', name: 'Copper', acMod: -1, compatibleBaseTags: [MaterialTag.WeaponShortBlade, MaterialTag.WeaponLongBlade, MaterialTag.WeaponAxe, MaterialTag.WeaponMace, MaterialTag.ArmorHeavy, MaterialTag.ShieldRigid, MaterialTag.AccessoryJewelry], fgColor: '#C68346', tags: [Tag.ArmorHeavy, Tag.MaterialMetal], weightMod: 0.8 },

  // Baseline, above is worse ↑
  { id: 'iron', name: 'Iron', baseline: true, compatibleBaseTags: [MaterialTag.WeaponShortBlade, MaterialTag.WeaponLongBlade, MaterialTag.WeaponAxe, MaterialTag.WeaponMace, MaterialTag.ArmorHeavy, MaterialTag.ShieldRigid, MaterialTag.AccessoryJewelry], fgColor: '#888', tags: [Tag.ArmorHeavy, Tag.MaterialMetal], weightMod: 1.0 },
  // Baseline, below is better ↓

  { id: 'silver', name: 'Silver', compatibleBaseTags: [MaterialTag.WeaponShortBlade, MaterialTag.WeaponLongBlade, MaterialTag.WeaponAxe, MaterialTag.WeaponMace, MaterialTag.ArmorHeavy, MaterialTag.ShieldRigid, MaterialTag.AccessoryJewelry], damageMod: 1, fgColor: '#C4C4C4', tags: [Tag.ArmorHeavy, Tag.MaterialMetal, Tag.MaterialPrecious], weightMod: 1 },
  { id: 'gold', name: 'Gold', acMod: -2, compatibleBaseTags: [MaterialTag.WeaponShortBlade, MaterialTag.WeaponLongBlade, MaterialTag.WeaponAxe, MaterialTag.WeaponMace, MaterialTag.ArmorHeavy, MaterialTag.ShieldRigid, MaterialTag.AccessoryJewelry], damageMod: 0, evMod: -2, fgColor: '#EFBF04', tags: [Tag.ArmorHeavy, Tag.MaterialMetal, Tag.MaterialPrecious], weightMod: 1.5 },
  { id: 'obsidian', name: 'Obsidian', acMod: -1, compatibleBaseTags: [MaterialTag.WeaponShortBlade, MaterialTag.WeaponLongBlade, MaterialTag.WeaponAxe, MaterialTag.ArmorHeavy, MaterialTag.ShieldRigid], damageMod: 2, evMod: 0, fgColor: '#bbb', tags: [Tag.ArmorHeavy, Tag.MaterialStone], weightMod: 0.9 },
  { id: 'steel', name: 'Steel', acMod: 1, compatibleBaseTags: [MaterialTag.WeaponShortBlade, MaterialTag.WeaponLongBlade, MaterialTag.WeaponAxe, MaterialTag.WeaponMace, MaterialTag.ArmorHeavy, MaterialTag.ShieldRigid], damageMod: 1, evMod: -1, fgColor: '#bbb', tags: [Tag.ArmorHeavy, Tag.MaterialMetal], weightMod: 1.2 },
  { id: 'dwarven-steel', name: 'Dwarven Steel', acMod: 2, compatibleBaseTags: [MaterialTag.WeaponShortBlade, MaterialTag.WeaponLongBlade, MaterialTag.WeaponAxe, MaterialTag.WeaponMace, MaterialTag.ArmorHeavy, MaterialTag.ShieldRigid], damageMod: 2, evMod: -2, fgColor: '#bbb', tags: [Tag.ArmorHeavy, Tag.MaterialMetal], weightMod: 1.3 },
  { id: 'mithril', name: 'Mithril', acMod: 2, compatibleBaseTags: [MaterialTag.WeaponShortBlade, MaterialTag.WeaponLongBlade, MaterialTag.WeaponAxe, MaterialTag.WeaponMace, MaterialTag.ArmorHeavy, MaterialTag.ShieldRigid, MaterialTag.AccessoryJewelry], damageMod: 1, evMod: 2, fgColor: '#AEBBDB', tags: [Tag.ArmorHeavy, Tag.MaterialMetal, Tag.MaterialPrecious], weightMod: 0.5 },
  { id: 'adamantite', name: 'Adamantite', acMod: 5, compatibleBaseTags: [MaterialTag.WeaponShortBlade, MaterialTag.WeaponLongBlade, MaterialTag.WeaponAxe, MaterialTag.WeaponMace, MaterialTag.ArmorHeavy, MaterialTag.ShieldRigid, MaterialTag.AccessoryJewelry], damageMod: 3, evMod: -3, fgColor: '#AEBBDB', tags: [Tag.ArmorHeavy, Tag.MaterialMetal, Tag.MaterialPrecious], weightMod: 1.6 },
];
