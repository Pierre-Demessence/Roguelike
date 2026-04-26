import { describe, expect, it } from 'vitest';

import { creature, deriveMaxHp, deriveMaxMp, materialItemWeight, player } from '@/content/builders';
import { getRace } from '@/content/registry';

describe('creature builder', () => {
  it('creates an orc with race-derived stats', () => {
    const template = creature({ id: 'orc', name: 'Orc', aiType: 'basic', classId: 'warrior', raceId: 'orc' });
    const fighter = template.components!.fighters as Record<string, unknown>;
    expect(fighter.raceId).toBe('orc');
    const attrs = fighter.attributes as Record<string, number>;
    expect(attrs.str).toBe(14);
    expect(attrs.con).toBe(12);
  });

  it('applies attribute overrides', () => {
    const template = creature({
      id: 'dummy',
      name: 'Dummy',
      aiType: 'basic',
      attributeOverrides: { con: 20, str: 1 },
      raceId: 'construct',
    });
    const fighter = template.components!.fighters as Record<string, unknown>;
    const attrs = fighter.attributes as Record<string, number>;
    expect(attrs.str).toBe(1);
    expect(attrs.con).toBe(20);
  });

  it('uses race glyph/color when not overridden', () => {
    const template = creature({ id: 'troll', name: 'Troll', aiType: 'basic', raceId: 'troll' });
    const rend = template.components!.renderables as Record<string, unknown>;
    expect(rend.glyph).toBe('T');
    expect(rend.fgColor).toBe('#4c8a3f');
    expect(rend.materialId).toBe('troll');
  });

  it('uses class color and tint id when a class is provided', () => {
    const template = creature({ id: 'orc', name: 'Orc', aiType: 'basic', classId: 'warrior', raceId: 'orc' });
    const rend = template.components!.renderables as Record<string, unknown>;
    expect(rend.fgColor).toBe('#d75a4a');
    expect(rend.materialId).toBe('warrior');
  });

  it('uses custom glyph/color when provided', () => {
    const template = creature({ id: 'boss', name: 'Boss Orc', aiType: 'basic', classId: 'warrior', fgColor: '#ff0', glyph: 'O', raceId: 'orc' });
    const rend = template.components!.renderables as Record<string, unknown>;
    expect(rend.glyph).toBe('O');
    expect(rend.fgColor).toBe('#ff0');
    expect(rend.materialId).toBe('warrior');
  });

  it('omits inventory and equipment when the race disables them', () => {
    const template = creature({
      id: 'bat',
      name: 'Bat',
      aiType: 'basic',
      hasEquipment: true,
      hasInventory: true,
      raceId: 'bat',
    });
    expect(template.components!.inventories).toBeUndefined();
    expect(template.components!.equipments).toBeUndefined();
  });

  it('creates inventory when equipment is allowed and requested', () => {
    const template = creature({
      id: 'orc-warrior',
      name: 'Orc Warrior',
      aiType: 'basic',
      classId: 'warrior',
      hasEquipment: true,
      raceId: 'orc',
    });
    expect(template.components!.inventories).toEqual({ items: [] });
    expect(template.components!.equipments).toBeDefined();
  });

  it('includes classId when provided', () => {
    const template = creature({ id: 'orc-warrior', name: 'Orc Warrior', aiType: 'basic', classId: 'warrior', raceId: 'orc' });
    const fighter = template.components!.fighters as Record<string, unknown>;
    expect(fighter.classId).toBe('warrior');
  });

  it('omits ai component when no aiType', () => {
    const template = creature({ id: 'npc', name: 'NPC', classId: 'warrior', raceId: 'human' });
    expect(template.components!.ais).toBeUndefined();
  });
});

describe('player builder', () => {
  it('creates a human warrior player', () => {
    const template = player({ name: 'Hero', classId: 'warrior', raceId: 'human' });
    expect(template.name).toBe('player');
    const fighter = template.components!.fighters as Record<string, unknown>;
    expect(fighter.raceId).toBe('human');
    expect(fighter.classId).toBe('warrior');
  });
});

describe('deriveMaxHp / deriveMaxMp', () => {
  it('uses race baseHp and hpGrowth', () => {
    const human = getRace('human');
    const hp = deriveMaxHp('human', human.baseStats, 1);
    // 20 + 1*(3 + max(0, 0)) = 23
    expect(hp).toBe(23);
  });

  it('dwarf has higher base HP', () => {
    const dwarf = getRace('dwarf');
    const hp = deriveMaxHp('dwarf', dwarf.baseStats, 1);
    // 25 + 1*(4 + max(0, 4)) = 33
    expect(hp).toBe(33);
  });

  /* Elf is currently disabled due to lack of a unique sprite, but this test should be re-enabled if/when it's added back in.
  it('elf has higher MP growth', () => {
    const elf = getRace('elf');
    const mp = deriveMaxMp('elf', elf.baseStats, 1);
    // 15 + 1*(3 + max(0, 4)) = 22
    expect(mp).toBe(22);
  });
  */

  it('construct has 0 growth', () => {
    const construct = getRace('construct');
    const hp = deriveMaxHp('construct', construct.baseStats, 5);
    // 20 + 5*(0 + max(0, 0)) = 20
    expect(hp).toBe(20);
  });

  it('construct has 0 MP', () => {
    const construct = getRace('construct');
    const mp = deriveMaxMp('construct', construct.baseStats, 1);
    expect(mp).toBe(0);
  });

  it('rejects classless creature when race requires a class', () => {
    expect(() => creature({
      id: 'orc',
      name: 'Orc',
      aiType: 'basic',
      raceId: 'orc',
    })).toThrow('Race \'orc\' requires a class');
  });

  it('rejects invalid race+class combo', () => {
    expect(() => creature({
      id: 'troll-warrior',
      name: 'Troll Warrior',
      aiType: 'basic',
      classId: 'warrior',
      raceId: 'troll',
    })).toThrow('Class \'warrior\' is not allowed for race \'troll\'');
  });
});

describe('materialItemWeight', () => {
  const makeBt = (weight: number) => ({ weight }) as Parameters<typeof materialItemWeight>[0];
  const makeMat = (weightMod: number) => ({ weightMod }) as Parameters<typeof materialItemWeight>[1];

  it('standard case: iron long sword = 4', () => {
    expect(materialItemWeight(makeBt(4), makeMat(1.0))).toBe(4);
  });

  it('clamps low results to 1', () => {
    // Cloth gloves: 1 × 0.4 = 0.4 → rounds to 0 → clamped to 1
    expect(materialItemWeight(makeBt(1), makeMat(0.4))).toBe(1);
  });

  it('returns 0 for zero-base-weight accessories', () => {
    expect(materialItemWeight(makeBt(0), makeMat(1.0))).toBe(0);
    expect(materialItemWeight(makeBt(0), makeMat(1.5))).toBe(0);
  });

  it('rounds correctly', () => {
    // Bone dagger: 2 × 0.7 = 1.4 → rounds to 1
    expect(materialItemWeight(makeBt(2), makeMat(0.7))).toBe(1);
    // Steel greatsword: 8 × 1.1 = 8.8 → rounds to 9
    expect(materialItemWeight(makeBt(8), makeMat(1.1))).toBe(9);
  });
});
