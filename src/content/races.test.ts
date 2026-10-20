import { describe, expect, it } from 'vitest';

import { CLASSES } from '@/content/classes';
import { RACES } from '@/content/races';
import { getAllClassIds, getAllRaces, getGameClass, getRace } from '@/content/registry';
import { canRaceHaveEquipment, canRaceHaveInventory, getValidClassIds, isClassAllowed, requiresClass } from '@/types/race';

const expectedClassIds = CLASSES.map(c => c.id);
const expectedRaceIds = RACES.map(r => r.id);

describe('race data', () => {
  it('getRace returns known races', () => {
    expect(getRace('human').name).toBe('Human');
    expect(getRace('dwarf').name).toBe('Dwarf');
    expect(getRace('spider').name).toBe('Spider');
    expect(getRace('orc').name).toBe('Orc');
    expect(getRace('troll').name).toBe('Troll');
    expect(getRace('construct').name).toBe('Construct');
  });

  it('throws on unknown race', () => {
    expect(() => getRace('alien')).toThrow('Unknown race: alien');
  });

  it('getAllRaces returns all races', () => {
    const races = getAllRaces();
    expect(races).toHaveLength(RACES.length);
    expect(races.map(r => r.id)).toEqual(expectedRaceIds);
  });

  it('human has balanced base stats', () => {
    const human = getRace('human');
    expect(human.baseStats.str).toBe(10);
    expect(human.baseStats.con).toBe(10);
  });

  it('non-gear races disable inventory and equipment', () => {
    for (const raceId of ['bat', 'slime', 'construct', 'spider', 'rat', 'snake', 'bear', 'scorpion', 'bee']) {
      const race = getRace(raceId);
      expect(canRaceHaveInventory(race)).toBe(false);
      expect(canRaceHaveEquipment(race)).toBe(false);
    }
  });

  it('only the construct (training dummy) has extreme HP regen', () => {
    for (const race of getAllRaces()) {
      if (race.id === 'construct')
        continue;
      expect(race.baseHpRegen, race.id).toBeLessThan(1);
    }
  });

  it('humanoid races allow inventory and equipment by default', () => {
    const human = getRace('human');
    expect(canRaceHaveInventory(human)).toBe(true);
    expect(canRaceHaveEquipment(human)).toBe(true);
  });
});

describe('class data', () => {
  it('getGameClass returns known classes', () => {
    expect(getGameClass('warrior').name).toBe('Warrior');
    expect(getGameClass('rogue').name).toBe('Rogue');
    expect(getGameClass('mage').name).toBe('Mage');
    expect(getGameClass('priest').name).toBe('Priest');
  });

  it('throws on unknown class', () => {
    expect(() => getGameClass('__missing_class__')).toThrow('Unknown class: __missing_class__');
  });

  it('getAllClassIds returns all class ids', () => {
    expect(getAllClassIds()).toEqual(expectedClassIds);
  });

  it('all classes define a foreground color', () => {
    for (const cls of CLASSES)
      expect(cls.fgColor).toMatch(/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i);
  });
});

describe('class restriction / compatibility', () => {
  const allClassIds = getAllClassIds();

  it('human allows all classes (exclude mode, empty list)', () => {
    const human = getRace('human');
    for (const classId of expectedClassIds)
      expect(isClassAllowed(human, classId)).toBe(true);
  });

  it('troll allows no classes (include mode, empty list)', () => {
    const troll = getRace('troll');
    for (const classId of expectedClassIds)
      expect(isClassAllowed(troll, classId)).toBe(false);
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
    expect(valid).toEqual(expectedClassIds);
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
