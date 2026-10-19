import { makeSeededRng } from '@pierre/ecs/modules/rng';
import { describe, expect, it } from 'vitest';

import { GROWTH_EPSILON, jitter, LOOT_DENSITY, LOOT_FACTOR, MAX_MONSTER_LVL, MONSTER_DENSITY, RACE_FRACTION, rollWeightedCount, SPICE_COUNT_WEIGHTS, SPICE_DEPTH_SHIFT, VARIANCE } from './encounter-tuning';

describe('encounter-tuning constants', () => {
  it('monster density > loot density', () => {
    expect(MONSTER_DENSITY).toBeGreaterThan(LOOT_DENSITY);
  });

  it('loot factor in (0, 1)', () => {
    expect(LOOT_FACTOR).toBeGreaterThan(0);
    expect(LOOT_FACTOR).toBeLessThan(1);
  });

  it('variance in (0, 1)', () => {
    expect(VARIANCE).toBeGreaterThan(0);
    expect(VARIANCE).toBeLessThan(1);
  });

  it('spice depth shift positive', () => {
    expect(SPICE_DEPTH_SHIFT).toBeGreaterThan(0);
  });

  it('spice count weights non-negative', () => {
    for (const w of SPICE_COUNT_WEIGHTS)
      expect(w).toBeGreaterThanOrEqual(0);
  });

  it('race fraction in (0, 1)', () => {
    expect(RACE_FRACTION).toBeGreaterThan(0);
    expect(RACE_FRACTION).toBeLessThan(1);
  });

  it('max monster level positive', () => {
    expect(MAX_MONSTER_LVL).toBeGreaterThan(1);
    expect(Number.isInteger(MAX_MONSTER_LVL)).toBe(true);
  });

  it('growth epsilon small and positive', () => {
    expect(GROWTH_EPSILON).toBeGreaterThan(0);
    expect(GROWTH_EPSILON).toBeLessThan(1);
  });
});

describe('jitter', () => {
  it('returns target when rng=0.5 (no jitter)', () => {
    const result = jitter(100, () => 0.5);
    expect(result).toBeCloseTo(100, 5);
  });

  it('returns target × (1 - V) when rng=0', () => {
    const result = jitter(100, () => 0, 0.25);
    expect(result).toBeCloseTo(100 * (1 - 0.25), 5);
  });

  it('returns target × (1 + V) when rng=1', () => {
    const result = jitter(100, () => 1, 0.25);
    expect(result).toBeCloseTo(100 * (1 + 0.25), 5);
  });

  it('respects custom variance', () => {
    const a = jitter(100, () => 1, 0.5);
    expect(a).toBeCloseTo(150, 5);
  });
});

describe('rollWeightedCount', () => {
  it('returns 0 when all weights are zero', () => {
    expect(rollWeightedCount([0, 0, 0], () => 0.5)).toBe(0);
  });

  it('always returns the only non-zero index', () => {
    const result = rollWeightedCount([0, 1, 0, 0], makeSeededRng(7));
    expect(result).toBe(1);
  });

  it('respects probability distribution over many rolls', () => {
    const weights = [0.10, 0.50, 0.30, 0.10];
    const counts = [0, 0, 0, 0];
    let seed = 42;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) % 0x100000000;
      return seed / 0x100000000;
    };
    const N = 10000;
    for (let i = 0; i < N; i++) {
      counts[rollWeightedCount(weights, rng)]++;
    }
    for (let i = 0; i < weights.length; i++) {
      const observed = counts[i] / N;
      expect(observed).toBeGreaterThan(weights[i] - 0.05);
      expect(observed).toBeLessThan(weights[i] + 0.05);
    }
  });
});
