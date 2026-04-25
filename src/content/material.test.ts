import { describe, expect, it } from 'vitest';

import { materialItem } from '@/content/builders';
import { getAllBaseTypes, getAllMaterials, getBaseType, getMaterial } from '@/content/registry';
import { BaseTypeTag, formatItemTag, MaterialCompatibilityTag } from '@/types/item-tags';
import { effectiveItemTags, isMaterialCompatible } from '@/types/material';

function components(template: ReturnType<typeof materialItem>) {
  return template.components!;
}

describe('material system', () => {
  describe('registry', () => {
    it('loads all base types', () => {
      const baseTypes = getAllBaseTypes();
      expect(baseTypes.length).toBeGreaterThanOrEqual(22);
    });

    it('loads all materials', () => {
      const materials = getAllMaterials();
      expect(materials.length).toBe(24);
    });

    it('getBaseType returns by id', () => {
      const bt = getBaseType('dagger');
      expect(bt.name).toBe('Dagger');
      expect(bt.category).toBe('weapon');
    });

    it('getMaterial returns by id', () => {
      const mat = getMaterial('iron');
      expect(mat.name).toBe('Iron');
      expect(mat.fgColor).toBe('#888');
    });

    it('getBaseType throws for unknown id', () => {
      expect(() => getBaseType('nonexistent')).toThrow('Unknown base type');
    });

    it('getMaterial throws for unknown id', () => {
      expect(() => getMaterial('nonexistent')).toThrow('Unknown material');
    });
  });

  describe('compatibility', () => {
    it('iron is compatible with dagger (weapon)', () => {
      expect(isMaterialCompatible(getBaseType('dagger'), getMaterial('iron'))).toBe(true);
    });

    it('cloth is not compatible with dagger (weapon)', () => {
      expect(isMaterialCompatible(getBaseType('dagger'), getMaterial('cloth'))).toBe(false);
    });

    it('leather is compatible with armor via medium armor tags', () => {
      expect(isMaterialCompatible(getBaseType('armor'), getMaterial('leather'))).toBe(true);
    });

    it('silk is compatible with light armor without base-type material ids', () => {
      expect(isMaterialCompatible(getBaseType('robe'), getMaterial('silk'))).toBe(true);
      expect(isMaterialCompatible(getBaseType('hat'), getMaterial('silk'))).toBe(true);
      expect(isMaterialCompatible(getBaseType('cloak'), getMaterial('silk'))).toBe(true);
    });

    it('bone is compatible with dagger but not long sword', () => {
      expect(isMaterialCompatible(getBaseType('dagger'), getMaterial('bone'))).toBe(true);
      expect(isMaterialCompatible(getBaseType('longSword'), getMaterial('bone'))).toBe(false);
    });

    it('wood is compatible with shields', () => {
      expect(isMaterialCompatible(getBaseType('buckler'), getMaterial('wood'))).toBe(true);
    });

    it('rejects when no fabrication tags overlap', () => {
      expect(isMaterialCompatible(getBaseType('greaves'), getMaterial('leather'))).toBe(false);
    });

    it('honors blocked material overrides before tag compatibility', () => {
      const baseType = { ...getBaseType('dagger'), blockedMaterialIds: ['iron'] };
      expect(isMaterialCompatible(baseType, getMaterial('iron'))).toBe(false);
    });

    it('honors allowed material overrides after blocked materials', () => {
      const baseType = { ...getBaseType('dagger'), allowedMaterialIds: ['cloth'], blockedMaterialIds: ['cloth'] };
      expect(isMaterialCompatible(baseType, getMaterial('cloth'))).toBe(false);

      const allowedBaseType = { ...getBaseType('dagger'), allowedMaterialIds: ['cloth'] };
      expect(isMaterialCompatible(allowedBaseType, getMaterial('cloth'))).toBe(true);
    });

    it('every base type has at least one valid material', () => {
      const baseTypes = getAllBaseTypes();
      const materials = getAllMaterials();
      for (const bt of baseTypes) {
        const valid = materials.filter(m => isMaterialCompatible(bt, m));
        expect(valid.length, `${bt.id} has no valid materials`).toBeGreaterThan(0);
      }
    });

    it('every spawning material has at least one valid base type', () => {
      const baseTypes = getAllBaseTypes();
      const materials = getAllMaterials();
      for (const material of materials) {
        const valid = baseTypes.filter(bt => isMaterialCompatible(bt, material));
        expect(valid.length, `${material.id} has no valid base types`).toBeGreaterThan(0);
      }
    });

    it('does not author orphaned compatibility tags', () => {
      const baseTags = new Set(getAllBaseTypes().flatMap(bt => bt.materialTags));
      const materialTags = new Set(getAllMaterials().flatMap(material => material.compatibleBaseTags));
      for (const tag of baseTags) {
        expect(materialTags.has(tag), `${tag} has no compatible material`).toBe(true);
      }
      for (const tag of materialTags) {
        expect(baseTags.has(tag), `${tag} has no compatible base type`).toBe(true);
      }
    });

    it('uses only canonical compatibility tags', () => {
      const canonical = new Set(Object.values(MaterialCompatibilityTag));
      for (const baseType of getAllBaseTypes()) {
        for (const tag of baseType.materialTags) {
          expect(canonical.has(tag), `${baseType.id} has unknown material tag ${tag}`).toBe(true);
        }
      }
      for (const material of getAllMaterials()) {
        for (const tag of material.compatibleBaseTags) {
          expect(canonical.has(tag), `${material.id} has unknown compatible tag ${tag}`).toBe(true);
        }
      }
    });

    it('formats every gameplay and compatibility tag', () => {
      const tags = new Set([...Object.values(BaseTypeTag), ...Object.values(MaterialCompatibilityTag)]);
      for (const tag of tags) {
        expect(formatItemTag(tag), `${tag} has no display label`).toBeTruthy();
      }
    });

    it('derives effective item tags from the base type and material', () => {
      expect(effectiveItemTags(getBaseType('armor'), getMaterial('leather'))).toEqual(
        expect.arrayContaining([BaseTypeTag.ArmorBody, BaseTypeTag.ArmorMedium, BaseTypeTag.MaterialLeather]),
      );
      expect(effectiveItemTags(getBaseType('armor'), getMaterial('leather'))).not.toContain(BaseTypeTag.ArmorHeavy);
      expect(effectiveItemTags(getBaseType('armor'), getMaterial('iron'))).toEqual(
        expect.arrayContaining([BaseTypeTag.ArmorBody, BaseTypeTag.ArmorHeavy, BaseTypeTag.MaterialMetal]),
      );
    });
  });

  describe('materialItem builder', () => {
    it('creates an iron dagger with correct stats', () => {
      const template = materialItem('dagger', 'iron');
      expect(template.name).toBe('iron-dagger');
      const r = components(template).renderables as { name: string; fgColor: string };
      expect(r.name).toBe('Iron Dagger');
      expect(r.fgColor).toBe('#888');
      const eq = components(template).equippables as { weaponStats: { damageDice: number; damageSides: number; damageBonus: number } };
      expect(eq.weaponStats.damageDice).toBe(1);
      expect(eq.weaponStats.damageSides).toBe(4);
      expect(eq.weaponStats.damageBonus).toBe(0);
    });

    it('steel sword gets +1 damage bonus from material', () => {
      const template = materialItem('longSword', 'steel');
      const eq = components(template).equippables as { weaponStats: { damageBonus: number } };
      expect(eq.weaponStats.damageBonus).toBe(1);
    });

    it('wood club gets -1 damage bonus', () => {
      const template = materialItem('club', 'wood');
      const eq = components(template).equippables as { weaponStats: { damageBonus: number } };
      expect(eq.weaponStats.damageBonus).toBe(-1);
    });

    it('creates a shield with block stats only (no AC/EV)', () => {
      const template = materialItem('buckler', 'iron');
      const eq = components(template).equippables as { shieldStats: Record<string, unknown>; armorStats?: unknown };
      expect(eq.shieldStats.blockChance).toBe(40);
      expect(eq.shieldStats.blockValue).toBe(2);
      expect(eq.shieldStats.maxBlocksPerTurn).toBe(1);
      expect(eq.armorStats).toBeUndefined();
      expect(eq.shieldStats).not.toHaveProperty('acBonus');
      expect(eq.shieldStats).not.toHaveProperty('evBonus');
    });

    it('steel armor gets +1 AC from material', () => {
      const template = materialItem('armor', 'steel');
      const eq = components(template).equippables as { armorStats: { acBonus: number; evBonus: number } };
      expect(eq.armorStats.acBonus).toBe(5);
      expect(eq.armorStats.evBonus).toBe(-2);
    });

    it('wood armor gets -1 EV from wood material', () => {
      const template = materialItem('armor', 'wood');
      const eq = components(template).equippables as { armorStats: { acBonus: number; evBonus: number } };
      expect(eq.armorStats.acBonus).toBe(4);
      expect(eq.armorStats.evBonus).toBe(-2);
    });

    it('cloth robe is neutral', () => {
      const template = materialItem('robe', 'cloth');
      const eq = components(template).equippables as { armorStats: { acBonus: number; evBonus: number } };
      expect(eq.armorStats.acBonus).toBe(1);
      expect(eq.armorStats.evBonus).toBe(0);
    });

    it('silk robe receives light material modifiers', () => {
      const template = materialItem('robe', 'silk');
      const eq = components(template).equippables as { armorStats: { acBonus: number; evBonus: number } };
      expect(eq.armorStats.acBonus).toBe(2);
      expect(eq.armorStats.evBonus).toBe(2);
    });

    it('adds effective item tags to generated material renderables', () => {
      const template = materialItem('armor', 'iron');
      const renderable = components(template).renderables as { spriteTags?: string[] };
      expect(renderable.spriteTags).toEqual(
        expect.arrayContaining([BaseTypeTag.ArmorBody, BaseTypeTag.ArmorHeavy, BaseTypeTag.MaterialMetal]),
      );
    });

    it('throws on incompatible material', () => {
      expect(() => materialItem('dagger', 'cloth')).toThrow('not compatible');
    });

    it('glyph color comes from material, glyph char from base type', () => {
      const template = materialItem('longSword', 'steel');
      const r = components(template).renderables as { fgColor: string; glyph: string; name: string };
      expect(r.fgColor).toBe('#bbb');
      expect(r.glyph).toBe('/');
      expect(r.name).toBe('Steel Long Sword');
    });

    it('creates accessory items', () => {
      const template = materialItem('ring', 'iron');
      expect(template.name).toBe('iron-ring');
      const r = components(template).renderables as { name: string };
      expect(r.name).toBe('Iron Ring');
    });

    it('two-handed weapon flag is preserved', () => {
      const template = materialItem('greatsword', 'iron');
      const eq = components(template).equippables as { weaponStats: { twoHanded: boolean } };
      expect(eq.weaponStats.twoHanded).toBe(true);
    });

    it('applies weapon enhancement to damage and accuracy', () => {
      const template = materialItem('longSword', 'iron', { enhancement: 3 });
      const r = components(template).renderables as { name: string };
      const eq = components(template).equippables as { enhancement?: number; weaponStats: { accuracyBonus: number; damageBonus: number } };
      expect(r.name).toBe('Iron Long Sword +3');
      expect(eq.enhancement).toBe(3);
      expect(eq.weaponStats.accuracyBonus).toBe(3);
      expect(eq.weaponStats.damageBonus).toBe(3);
    });

    it('applies armor enhancement only to positive base-plus-material stats', () => {
      const boots = materialItem('boots', 'leather', { enhancement: 2 });
      const bootsEq = components(boots).equippables as { armorStats: { acBonus: number; evBonus: number } };
      expect(bootsEq.armorStats.acBonus).toBe(0);
      expect(bootsEq.armorStats.evBonus).toBe(3);

      const helmet = materialItem('helmet', 'iron', { enhancement: 2 });
      const helmetEq = components(helmet).equippables as { armorStats: { acBonus: number; evBonus: number } };
      expect(helmetEq.armorStats.acBonus).toBe(4);
      expect(helmetEq.armorStats.evBonus).toBe(-1);
    });

    it('rejects enhancement when an item has no positive enhancement target', () => {
      expect(() => materialItem('hat', 'cloth', { enhancement: 1 })).toThrow('has no effect');
      expect(() => materialItem('ring', 'iron', { enhancement: 1 })).toThrow('has no effect');
    });

    it('applies attribute suffix enchantments to any equipment', () => {
      const template = materialItem('ring', 'iron', { enchantmentIds: ['ofStrength'] });
      const r = components(template).renderables as { name: string };
      const eq = components(template).equippables as { enchantmentIds?: string[] };
      expect(r.name).toBe('Iron Ring of Strength');
      expect(eq.enchantmentIds).toEqual(['ofStrength']);
    });

    it('applies Vicious as a weapon-only prefix enchantment', () => {
      const template = materialItem('longSword', 'iron', { enchantmentIds: ['vicious'] });
      const r = components(template).renderables as { name: string };
      const eq = components(template).equippables as { weaponStats: { critMultiplier: number } };
      expect(r.name).toBe('Vicious Iron Long Sword');
      expect(eq.weaponStats.critMultiplier).toBe(2.25);
      expect(() => materialItem('helmet', 'iron', { enchantmentIds: ['vicious'] })).toThrow('cannot be applied');
    });

    it('applies Bulky weight penalty as a negative prefix enchantment', () => {
      const template = materialItem('kiteShield', 'iron', { enchantmentIds: ['bulky'] });
      const r = components(template).renderables as { name: string };
      const info = components(template).itemInfos as { weight: number };
      expect(r.name).toBe('Bulky Iron Kite Shield');
      expect(info.weight).toBe(9);
    });
  });
});
