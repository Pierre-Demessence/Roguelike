import { describe, expect, it } from 'vitest';

import { getAllClassIds, getAllRaces, getGameClass, getRace } from '@/content/registry';
import { getValidClassIds, isClassAllowed, requiresClass } from '@/types/race';

describe('race data', () => {
  it('getRace returns known races', () => {
    expect(getRace('human').name).toBe('Human');
    expect(getRace('dwarf').name).toBe('Dwarf');
    expect(getRace('elf').name).toBe('Elf');
    expect(getRace('orc').name).toBe('Orc');
    expect(getRace('troll').name).toBe('Troll');
    expect(getRace('construct').name).toBe('Construct');
  });

  it('throws on unknown race', () => {
    expect(() => getRace('alien')).toThrow('Unknown race: alien');
  });

  it('getAllRaces returns all races', () => {
    const races = getAllRaces();
    expect(races.length).toBe(6);
    expect(races.map(r => r.id)).toContain('human');
    expect(races.map(r => r.id)).toContain('troll');
  });

  it('human has balanced base stats', () => {
    const human = getRace('human');
    expect(human.baseStats.str).toBe(10);
    expect(human.baseStats.con).toBe(10);
  });
});

describe('class data', () => {
  it('getGameClass returns known classes', () => {
    expect(getGameClass('warrior').name).toBe('Warrior');
    expect(getGameClass('rogue').name).toBe('Rogue');
    expect(getGameClass('mage').name).toBe('Mage');
  });

  it('throws on unknown class', () => {
    expect(() => getGameClass('bard')).toThrow('Unknown class: bard');
  });

  it('getAllClassIds returns 3 class ids', () => {
    expect(getAllClassIds()).toEqual(['warrior', 'rogue', 'mage']);
  });
});

describe('class restriction / compatibility', () => {
  const allClassIds = getAllClassIds();

  it('human allows all classes (exclude mode, empty list)', () => {
    const human = getRace('human');
    expect(isClassAllowed(human, 'warrior')).toBe(true);
    expect(isClassAllowed(human, 'rogue')).toBe(true);
    expect(isClassAllowed(human, 'mage')).toBe(true);
  });

  it('troll allows no classes (include mode, empty list)', () => {
    const troll = getRace('troll');
    expect(isClassAllowed(troll, 'warrior')).toBe(false);
    expect(isClassAllowed(troll, 'rogue')).toBe(false);
    expect(isClassAllowed(troll, 'mage')).toBe(false);
  });

  it('classless allowed only for races that do not require a class', () => {
    const troll = getRace('troll');
    expect(isClassAllowed(troll, undefined)).toBe(true);
    const human = getRace('human');
    expect(isClassAllowed(human, undefined)).toBe(false);
  });

  it('requiresClass: exclude mode races require a class', () => {
    expect(requiresClass(getRace('human'))).toBe(true);
    expect(requiresClass(getRace('orc'))).toBe(true);
  });

  it('requiresClass: include-empty races do not require a class', () => {
    expect(requiresClass(getRace('troll'))).toBe(false);
    expect(requiresClass(getRace('construct'))).toBe(false);
  });

  it('getValidClassIds returns correct list for human', () => {
    const human = getRace('human');
    const valid = getValidClassIds(human, allClassIds);
    expect(valid).toEqual(['warrior', 'rogue', 'mage']);
  });

  it('getValidClassIds returns empty for troll', () => {
    const troll = getRace('troll');
    const valid = getValidClassIds(troll, allClassIds);
    expect(valid).toEqual([]);
  });

  it('include mode with non-empty list allows only listed classes', () => {
    const mockRace = {
      ...getRace('human'),
      classRestriction: { classIds: ['warrior'], mode: 'include' as const },
    };
    expect(isClassAllowed(mockRace, 'warrior')).toBe(true);
    expect(isClassAllowed(mockRace, 'mage')).toBe(false);
  });

  it('exclude mode with non-empty list blocks listed classes', () => {
    const mockRace = {
      ...getRace('human'),
      classRestriction: { classIds: ['mage'], mode: 'exclude' as const },
    };
    expect(isClassAllowed(mockRace, 'warrior')).toBe(true);
    expect(isClassAllowed(mockRace, 'mage')).toBe(false);
  });
});
