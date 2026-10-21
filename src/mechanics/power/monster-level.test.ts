import type { Race } from '@/types/race';

import { describe, expect, it } from 'vitest';

import { GROWTH_EPSILON, MAX_MONSTER_LVL, RACE_FRACTION, VARIANCE } from './encounter-tuning';
import { monsterRaceP, sizeMonster, solveMonsterLevel } from './monster-level';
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
  weightedStatGrowth: { pointsPerLevel: 0 },
};

describe('solveMonsterLevel', () => {
  it('linear race hits target within ½ × growthP', () => {
    const baseP = monsterRaceP(linearRace, 1);
    const growthP = monsterRaceP(linearRace, 2) - baseP;

    // Additive offsets in growthP units: a multiple of baseP can exceed
    // MAX_MONSTER_LVL for a race whose base is small.
    for (const levelsAbove of [3, 10, 30, 80]) {
      const raceTargetP = baseP + levelsAbove * growthP;
      const { actualRaceP, level } = solveMonsterLevel(linearRace, raceTargetP);
      expect(level).toBeGreaterThan(1);
      // Attribute points are rounded per level, so growth is near-linear: allow one rounding step.
      expect(Math.abs(actualRaceP - raceTargetP)).toBeLessThanOrEqual(growthP / 2 + 1);
    }
  });

  it('prices the attributes a monster gains per level, not only the pools', () => {
    expect(monsterRaceP(linearRace, 5)).toBeGreaterThan(pBaseRace(linearRace, 5));
    // The pools alone would put this target near level 5; the attributes make it reach it sooner.
    const target = pBaseRace(linearRace, 5);
    expect(solveMonsterLevel(linearRace, target).level).toBeLessThan(5);
  });

  it('returns the closest level, never a neighbour that is further away', () => {
    for (let target = 20; target < 400; target += 7) {
      const { actualRaceP, level } = solveMonsterLevel(linearRace, target);
      for (const other of [level - 1, level + 1]) {
        if (other < 1)
          continue;
        expect(Math.abs(actualRaceP - target)).toBeLessThanOrEqual(Math.abs(monsterRaceP(linearRace, other) - target) + 1e-9);
      }
    }
  });

  it('zero-growth race always returns level 1', () => {
    for (const target of [10, 100, 1000, 10000]) {
      const { actualRaceP, level } = solveMonsterLevel(flatRace, target);
      expect(level).toBe(1);
      expect(actualRaceP).toBeCloseTo(monsterRaceP(flatRace, 1));
    }
  });

  it('race already too strong returns level 1', () => {
    const baseP = monsterRaceP(linearRace, 1);
    const { level } = solveMonsterLevel(linearRace, baseP - 1);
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

  it('actualRaceP equals monsterRaceP(race, level) exactly', () => {
    const { actualRaceP, level } = solveMonsterLevel(linearRace, 250);
    expect(actualRaceP).toBe(monsterRaceP(linearRace, level));
  });

  it('growth just above epsilon still scales', () => {
    const slightGrowth: Race = { ...linearRace, hpGrowth: GROWTH_EPSILON * 100, mpGrowth: 0 };
    const slight: Race = { ...slightGrowth, weightedStatGrowth: { pointsPerLevel: 0 } };
    const baseP = monsterRaceP(slight, 1);
    const growthP = monsterRaceP(slight, 2) - baseP;
    const { level } = solveMonsterLevel(slight, baseP + growthP * 4);
    expect(level).toBeGreaterThan(1);
  });
});

describe('sizeMonster', () => {
  it('solves the level from the unjittered target, whatever the rng draws (OG7)', () => {
    const floorD = 60;
    const levels = [0, 0.25, 0.5, 0.75, 0.999].map(draw => sizeMonster(linearRace, floorD, () => draw).level);
    expect(new Set(levels).size).toBe(1);
    expect(levels[0]).toBe(solveMonsterLevel(linearRace, RACE_FRACTION * floorD).level);
  });

  it('applies the variance to the gear budget only, around what the race leaves of D', () => {
    const floorD = 60;
    const { actualRaceP } = solveMonsterLevel(linearRace, RACE_FRACTION * floorD);
    const remainder = floorD - actualRaceP;
    expect(sizeMonster(linearRace, floorD, () => 0.5).equipBudget).toBeCloseTo(remainder, 9);
    expect(sizeMonster(linearRace, floorD, () => 0).equipBudget).toBeCloseTo(remainder * (1 - VARIANCE), 9);
    expect(sizeMonster(linearRace, floorD, () => 1).equipBudget).toBeCloseTo(remainder * (1 + VARIANCE), 9);
  });

  it('never gives a negative gear budget', () => {
    expect(sizeMonster(linearRace, 1, () => 0.9).equipBudget).toBe(0);
  });
});
