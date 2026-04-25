import type { SpawnTemplate } from './spawn-planner';

import { describe, expect, it } from 'vitest';

import { spawnEnemiesForFloor } from './spawn-planner';

/** Mulberry32 — small, deterministic PRNG for tests. */
function rngFromSeed(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const POOL: readonly SpawnTemplate[] = [
  { id: 'rat', P: 10 },
  { id: 'goblin', P: 30 },
  { id: 'orc', P: 60 },
  { id: 'troll', P: 120 },
  { id: 'dragon', eliteOrBoss: true, P: 600 },
];

const baseOpts = {
  D: 1,
  equipFraction: 0.5,
  kHard: 2.0,
  maxOvershoot: 0.15,
  playerBand: 100,
  pool: POOL,
};

describe('spawnenemiesforfloor', () => {
  it('returns empty array when budget is zero or negative', () => {
    const empty = spawnEnemiesForFloor({ ...baseOpts, enemyBudget: 0, rng: rngFromSeed(1) });
    expect(empty).toEqual([]);
    const negative = spawnEnemiesForFloor({ ...baseOpts, enemyBudget: -100, rng: rngFromSeed(1) });
    expect(negative).toEqual([]);
  });

  it('returns empty array when filtered pool is empty', () => {
    const result = spawnEnemiesForFloor({
      ...baseOpts,
      enemyBudget: 500,
      pool: [{ id: 'late', maxD: 5, minD: 10, P: 50 }],
      rng: rngFromSeed(1),
    });
    expect(result).toEqual([]);
  });

  it('honors enemyBudget within overshoot tolerance', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const result = spawnEnemiesForFloor({ ...baseOpts, enemyBudget: 500, rng: rngFromSeed(seed) });
      const totalCost = result.reduce((sum, p) => sum + p.template.P + p.equipBudget, 0);
      expect(totalCost).toBeLessThanOrEqual(500 * 1.15);
    }
  });

  it('enforces per-entity cap (kHard * playerBand) for non-elite picks', () => {
    const result = spawnEnemiesForFloor({
      ...baseOpts,
      enemyBudget: 5000,
      kHard: 1.5,
      playerBand: 50,
      rng: rngFromSeed(1),
    });
    const cap = 1.5 * 50;
    for (const pick of result) {
      if (pick.template.eliteOrBoss)
        continue;
      const cost = pick.template.P + pick.equipBudget;
      expect(cost).toBeLessThanOrEqual(cap);
    }
  });

  it('allows eliteOrBoss templates to exceed the per-entity cap', () => {
    const elitePool: SpawnTemplate[] = [
      { id: 'rat', P: 10 },
      { id: 'demigod', eliteOrBoss: true, P: 500 },
    ];
    let elitePickedAtLeastOnce = false;
    for (let seed = 1; seed <= 40; seed++) {
      const result = spawnEnemiesForFloor({
        ...baseOpts,
        enemyBudget: 1500,
        kHard: 1.5,
        playerBand: 50,
        pool: elitePool,
        rng: rngFromSeed(seed),
      });
      if (result.some(p => p.template.id === 'demigod'))
        elitePickedAtLeastOnce = true;
    }
    expect(elitePickedAtLeastOnce).toBe(true);
  });

  it('filters pool through poolForFloor (depth gating)', () => {
    const gatedPool: SpawnTemplate[] = [
      { id: 'early', maxD: 3, P: 20 },
      { id: 'mid', maxD: 8, minD: 4, P: 30 },
      { id: 'late', minD: 9, P: 40 },
    ];
    const earlyResult = spawnEnemiesForFloor({ ...baseOpts, D: 1, enemyBudget: 500, pool: gatedPool, rng: rngFromSeed(1) });
    expect(earlyResult.every(p => p.template.id === 'early')).toBe(true);
    const lateResult = spawnEnemiesForFloor({ ...baseOpts, D: 12, enemyBudget: 500, pool: gatedPool, rng: rngFromSeed(1) });
    expect(lateResult.every(p => p.template.id === 'late')).toBe(true);
  });

  it('skips zero-weight entries', () => {
    const pool: SpawnTemplate[] = [
      { id: 'zero', P: 30, spawnWeight: 0 },
      { id: 'one', P: 30, spawnWeight: 1 },
    ];
    const result = spawnEnemiesForFloor({ ...baseOpts, enemyBudget: 200, pool, rng: rngFromSeed(1) });
    expect(result.every(p => p.template.id === 'one')).toBe(true);
  });

  it('honors spawnWeight ratios', () => {
    const pool: SpawnTemplate[] = [
      { id: 'rare', P: 30, spawnWeight: 1 },
      { id: 'common', P: 30, spawnWeight: 9 },
    ];
    const counts: Record<string, number> = { common: 0, rare: 0 };
    for (let seed = 1; seed <= 30; seed++) {
      const result = spawnEnemiesForFloor({ ...baseOpts, enemyBudget: 1000, pool, rng: rngFromSeed(seed) });
      for (const pick of result) counts[pick.template.id]++;
    }
    expect(counts.common).toBeGreaterThan(counts.rare * 3);
  });

  it('produces non-empty output for a reasonable budget', () => {
    const result = spawnEnemiesForFloor({ ...baseOpts, enemyBudget: 300, rng: rngFromSeed(1) });
    expect(result.length).toBeGreaterThan(0);
  });

  it('is deterministic given a seeded rng', () => {
    const a = spawnEnemiesForFloor({ ...baseOpts, enemyBudget: 800, rng: rngFromSeed(42) });
    const b = spawnEnemiesForFloor({ ...baseOpts, enemyBudget: 800, rng: rngFromSeed(42) });
    expect(a.map(p => p.template.id)).toEqual(b.map(p => p.template.id));
  });

  it('terminates even when no template fits remaining budget', () => {
    const pool: SpawnTemplate[] = [{ id: 'huge', P: 1000 }];
    const result = spawnEnemiesForFloor({
      ...baseOpts,
      enemyBudget: 50,
      kHard: 5.0,
      playerBand: 10000,
      pool,
      rng: rngFromSeed(1),
    });
    expect(result).toEqual([]);
  });

  it('reports equipBudget = P * equipFraction', () => {
    const result = spawnEnemiesForFloor({ ...baseOpts, enemyBudget: 500, equipFraction: 0.4, rng: rngFromSeed(1) });
    for (const pick of result) {
      expect(pick.equipBudget).toBeCloseTo(pick.template.P * 0.4, 6);
    }
  });

  it('biases the first pick toward fitting the remaining budget', () => {
    const pool: SpawnTemplate[] = [
      { id: 'tiny', P: 5 },
      { id: 'big', P: 60 },
    ];
    const firstCounts: Record<string, number> = { big: 0, tiny: 0 };
    for (let seed = 1; seed <= 60; seed++) {
      const result = spawnEnemiesForFloor({
        ...baseOpts,
        enemyBudget: 100,
        kHard: 5.0,
        playerBand: 100,
        pool,
        rng: rngFromSeed(seed),
      });
      if (result.length > 0)
        firstCounts[result[0].template.id]++;
    }
    expect(firstCounts.big).toBeGreaterThan(firstCounts.tiny * 3);
  });
});
