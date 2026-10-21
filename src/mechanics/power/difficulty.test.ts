import { beforeAll, describe, expect, it } from 'vitest';

import { getAllClasses, getAllRaces, getGameClass, getRace } from '@/content/registry';

import {
  ALPHA,
  calibrateD0,
  D,
  enumerateStartingCombos,
  growth,
  pStartingPlayerForCombo,
} from './difficulty';

import '@/content/loader';

describe('growth(floor)', () => {
  it('returns 0 at floor 1 so d(1) anchors exactly to d_0', () => {
    expect(growth(1)).toBe(0);
  });

  it('is monotonically non-decreasing across the first 50 floors', () => {
    let prev = growth(1);
    for (let f = 2; f <= 50; f++) {
      const cur = growth(f);
      expect(cur).toBeGreaterThanOrEqual(prev);
      prev = cur;
    }
  });

  it('clamps non-positive or fractional inputs to floor 1', () => {
    expect(growth(0)).toBe(0);
    expect(growth(-5)).toBe(0);
    expect(growth(1.4)).toBe(0);
  });

  it('has positive growth from floor 2 onward', () => {
    expect(growth(2)).toBeGreaterThan(0);
    expect(growth(10)).toBeGreaterThan(growth(2));
  });
});

describe('d(floor, d0)', () => {
  it('returns d0 at floor 1', () => {
    expect(D(1, 100)).toBe(100);
  });

  it('is strictly monotonic from floor 1 to 50', () => {
    let prev = D(1, 100);
    for (let f = 2; f <= 50; f++) {
      const cur = D(f, 100);
      expect(cur).toBeGreaterThan(prev);
      prev = cur;
    }
  });
});

describe('pstartingplayerforcombo', () => {
  beforeAll(() => {
    expect(getAllRaces().length).toBeGreaterThan(0);
    expect(getAllClasses().length).toBeGreaterThan(0);
  });

  it('returns a positive finite value for every loaded combo', () => {
    for (const race of getAllRaces()) {
      if (!race.playable)
        continue;
      for (const cls of getAllClasses()) {
        const p = pStartingPlayerForCombo(race, cls);
        expect(Number.isFinite(p)).toBe(true);
        expect(p).toBeGreaterThan(0);
      }
    }
  });

  it('changes when the class loadout changes', () => {
    const race = getRace('human');
    const warrior = getGameClass('warrior');
    const mage = getGameClass('mage');
    const pWarrior = pStartingPlayerForCombo(race, warrior);
    const pMage = pStartingPlayerForCombo(race, mage);
    expect(pWarrior).not.toBe(pMage);
  });
});

describe('enumeratestartingcombos', () => {
  it('only yields playable races', () => {
    const combos = enumerateStartingCombos();
    expect(combos.length).toBeGreaterThan(0);
    for (const combo of combos) {
      const race = getRace(combo.raceId);
      expect(race.playable).toBe(true);
    }
  });

  it('leaves out classes with no starting kit, and keeps every class that has one', () => {
    const combos = enumerateStartingCombos();
    const kitless = getAllClasses().filter(cls => cls.startingEquipment.length === 0).map(cls => cls.id);
    const kitted = getAllClasses().filter(cls => cls.startingEquipment.length > 0).map(cls => cls.id);
    expect(kitless.length).toBeGreaterThan(0);
    expect(combos.filter(combo => kitless.includes(combo.classId))).toEqual([]);
    for (const classId of kitted)
      expect(combos.some(combo => combo.classId === classId)).toBe(true);
  });

  it('respects per-race classrestriction', () => {
    const combos = enumerateStartingCombos();
    for (const combo of combos) {
      const race = getRace(combo.raceId);
      const r = race.classRestriction;
      const allowed = r.mode === 'include'
        ? r.classIds.includes(combo.classId)
        : !r.classIds.includes(combo.classId);
      expect(allowed).toBe(true);
    }
  });
});

describe('calibrated0', () => {
  it('returns d_0 = alpha * mean across combos', () => {
    const result = calibrateD0(1.0);
    expect(result.D_0).toBeCloseTo(result.mean, 10);
    expect(result.alpha).toBe(1.0);
  });

  it('scales d_0 linearly with alpha', () => {
    const a = calibrateD0(0.8);
    const b = calibrateD0(1.2);
    expect(b.D_0 / a.D_0).toBeCloseTo(1.2 / 0.8, 6);
  });

  it('reports min <= mean <= max', () => {
    const result = calibrateD0();
    expect(result.min).toBeLessThanOrEqual(result.mean);
    expect(result.mean).toBeLessThanOrEqual(result.max);
  });

  it('uses default alpha when called with no args', () => {
    const result = calibrateD0();
    expect(result.alpha).toBe(ALPHA);
  });

  it('produces a positive finite d_0', () => {
    const result = calibrateD0();
    expect(Number.isFinite(result.D_0)).toBe(true);
    expect(result.D_0).toBeGreaterThan(0);
  });

  it('reports starting-balance spread for the equipower diagnostic', () => {
    const result = calibrateD0();
    expect(result.spread).toBeGreaterThanOrEqual(0);
    if (result.spread > 0.20) {
      console.warn(
        `[power-budget] starting-balance spread = ${(result.spread * 100).toFixed(1)}% (gate: <= 20%). per-combo p:`,
        result.combos.map(c => `${c.raceId}/${c.classId}=${c.P.toFixed(1)}`).join(', '),
      );
    }
  });
});
