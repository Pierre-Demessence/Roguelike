import type { Race } from '@/types/race';

import { describe, expect, it } from 'vitest';

import { GROWTH_EPSILON, MAX_MONSTER_LVL } from './encounter-tuning';
import { solveMonsterLevel } from './monster-level';
import { pBaseRace } from './p';

const linearRace: Race = {
  id: 'linear',
  name: 'Linear',
  baseHp: 10,
  baseHpRegen: 0.2,
  baseMp: 4,
  baseMpRegen: 0.1,
  baseStats: { agi: 10, con: 10, dex: 10, int: 10, lck: 10, per: 10, str: 10, wil: 10 },
  classRestriction: { classIds: [], mode: 'exclude' },
  fgColor: '#fff',
  glyph: 'L',
  hpGrowth: 2,
  mpGrowth: 1,
  playable: false,
  statGrowth: {},
};

const flatRace: Race = {
  ...linearRace,
  id: 'flat',
  name: 'Flat',
  hpGrowth: 0,
  mpGrowth: 0,
};

describe('solveMonsterLevel', () => {
  it('linear race hits target within ½ × growthP', () => {
    const baseP = pBaseRace(linearRace, 1);
    const growthP = pBaseRace(linearRace, 2) - baseP;

    for (const targetMul of [1.5, 3, 7, 15]) {
      const raceTargetP = baseP * targetMul;
      const { actualRaceP, level } = solveMonsterLevel(linearRace, raceTargetP);
      expect(level).toBeGreaterThan(1);
      expect(Math.abs(actualRaceP - raceTargetP)).toBeLessThanOrEqual(growthP / 2 + 1e-9);
    }
  });

  it('zero-growth race always returns level 1', () => {
    for (const target of [10, 100, 1000, 10000]) {
      const { actualRaceP, level } = solveMonsterLevel(flatRace, target);
      expect(level).toBe(1);
      expect(actualRaceP).toBeCloseTo(pBaseRace(flatRace, 1));
    }
  });

  it('race already too strong returns level 1', () => {
    const baseP = pBaseRace(linearRace, 1);
    const { level } = solveMonsterLevel(linearRace, baseP * 0.5);
    expect(level).toBe(1);
  });

  it('clamps to MAX_MONSTER_LVL', () => {
    const { level } = solveMonsterLevel(linearRace, 1e9);
    expect(level).toBe(MAX_MONSTER_LVL);
  });

  it('deterministic — same input returns same output', () => {
    const a = solveMonsterLevel(linearRace, 500);
    const b = solveMonsterLevel(linearRace, 500);
    expect(a).toEqual(b);
  });

  it('actualRaceP equals pBaseRace(race, level) exactly', () => {
    const { actualRaceP, level } = solveMonsterLevel(linearRace, 250);
    expect(actualRaceP).toBe(pBaseRace(linearRace, level));
  });

  it('growth just above epsilon still scales', () => {
    const slightGrowth: Race = { ...linearRace, hpGrowth: GROWTH_EPSILON * 100, mpGrowth: 0 };
    const baseP = pBaseRace(slightGrowth, 1);
    const { level } = solveMonsterLevel(slightGrowth, baseP * 5);
    expect(level).toBeGreaterThan(1);
  });
});
