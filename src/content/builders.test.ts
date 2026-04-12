import { describe, expect, it } from 'vitest';

import { creature, deriveMaxHp, deriveMaxMp, player } from '@/content/builders';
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
    const template = creature({ id: 'orc', name: 'Orc', aiType: 'basic', classId: 'warrior', raceId: 'orc' });
    const rend = template.components!.renderables as Record<string, unknown>;
    expect(rend.glyph).toBe('o');
    expect(rend.fgColor).toBe('#3f3');
  });

  it('uses custom glyph/color when provided', () => {
    const template = creature({ id: 'boss', name: 'Boss Orc', aiType: 'basic', classId: 'warrior', fgColor: '#ff0', glyph: 'O', raceId: 'orc' });
    const rend = template.components!.renderables as Record<string, unknown>;
    expect(rend.glyph).toBe('O');
    expect(rend.fgColor).toBe('#ff0');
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

  it('elf has higher MP growth', () => {
    const elf = getRace('elf');
    const mp = deriveMaxMp('elf', elf.baseStats, 1);
    // 15 + 1*(3 + max(0, 4)) = 22
    expect(mp).toBe(22);
  });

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
