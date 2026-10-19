import { describe, expect, it } from 'vitest';

import {
  BASE_THROW_RANGE,
  MAX_THROW_ACCURACY,
  MIN_THROW_ACCURACY,
  MIN_THROW_RANGE,
  THROW_ACCURACY_BASE,
  THROW_ACCURACY_LOSS_PER_TILE,
  THROW_ACCURACY_PER_DEX_MOD,
} from '@/config/constants';
import { sequenceRng } from '@/test/helpers';

import { computeThrowAccuracy, computeThrowRange, resolveThrowLanding } from './throw';

describe('computeThrowRange', () => {
  it('returns base range when strMod is 0', () => {
    expect(computeThrowRange(0)).toBe(BASE_THROW_RANGE);
  });

  it('increases range with positive strMod', () => {
    expect(computeThrowRange(4)).toBe(BASE_THROW_RANGE + 4);
  });

  it('clamps to minimum range with very negative strMod', () => {
    expect(computeThrowRange(-10)).toBe(MIN_THROW_RANGE);
  });
});

describe('computeThrowAccuracy', () => {
  it('returns base accuracy at distance 0 with 0 dexMod', () => {
    expect(computeThrowAccuracy(0, 0)).toBe(THROW_ACCURACY_BASE);
  });

  it('reduces accuracy with distance', () => {
    const acc = computeThrowAccuracy(0, 3);
    expect(acc).toBe(THROW_ACCURACY_BASE - 3 * THROW_ACCURACY_LOSS_PER_TILE);
  });

  it('increases accuracy with positive dexMod', () => {
    const acc = computeThrowAccuracy(4, 3);
    expect(acc).toBe(THROW_ACCURACY_BASE + 4 * THROW_ACCURACY_PER_DEX_MOD - 3 * THROW_ACCURACY_LOSS_PER_TILE);
  });

  it('clamps to minimum accuracy', () => {
    expect(computeThrowAccuracy(-5, 20)).toBe(MIN_THROW_ACCURACY);
  });

  it('clamps to maximum accuracy', () => {
    expect(computeThrowAccuracy(10, 0)).toBe(MAX_THROW_ACCURACY);
  });
});

describe('resolveThrowLanding', () => {
  const neverBlocked = () => false;
  const trajectory = [
    { x: 5, y: 5 },
    { x: 6, y: 5 },
    { x: 7, y: 5 },
    { x: 8, y: 5 },
  ];

  it('lands on target when accurate and within range', () => {
    const rng = sequenceRng([0.0]); // accuracy passes (0 < accuracy)

    const result = resolveThrowLanding(trajectory, 3, 5, 0, neverBlocked, rng);
    expect(result.x).toBe(8);
    expect(result.y).toBe(5);
    expect(result.accurate).toBe(true);
  });

  it('falls short at max range with STR shortfall', () => {
    const rng = sequenceRng([0.1, 0.0]); // shortfall triggers (< 0.25); accuracy passes

    const result = resolveThrowLanding(trajectory, 4, 5, 0, neverBlocked, rng);
    // Should be one tile short of target
    expect(result.x).toBe(7);
    expect(result.y).toBe(5);
  });

  it('deflects to adjacent tile on accuracy miss', () => {
    const rng = sequenceRng([0.99, 0.0]); // accuracy fails (99 >= 65); picks first valid offset

    const result = resolveThrowLanding(trajectory, 3, 5, 0, neverBlocked, rng);
    expect(result.accurate).toBe(false);
    const dx = Math.abs(result.x - 8);
    const dy = Math.abs(result.y - 5);
    expect(dx + dy).toBe(1);
  });

  it('lands on the previous tile when the accurate landing tile is blocked', () => {
    const rng = sequenceRng([0.0]); // accurate

    const result = resolveThrowLanding(trajectory, 3, 5, 0, (x, _y) => x === 8, rng);

    expect(result).toEqual({ accurate: true, x: 7, y: 5 });
  });

  it('deflects from the tile before the wall when the throw is inaccurate', () => {
    const rng = sequenceRng([0.99, 0.0]); // accuracy fails; picks the first valid offset

    const result = resolveThrowLanding(trajectory, 3, 5, 0, (x, y) => x === 8 && y === 5, rng);

    expect(result.accurate).toBe(false);
    expect(Math.abs(result.x - 7) + Math.abs(result.y - 5)).toBe(1); // one step from (7,5), not from the wall
    expect(result.x === 8 && result.y === 5).toBe(false);
  });

  it('lands on the origin when the whole trajectory after it is blocked', () => {
    const rng = sequenceRng([0.0]); // accurate

    const result = resolveThrowLanding(trajectory, 3, 5, 0, (x, _y) => x > 5, rng);

    expect(result).toEqual({ accurate: true, x: 5, y: 5 });
  });

  it('stays on resolved tile when all neighbors are blocked', () => {
    const onlyLandingOpen = (x: number, y: number) => !(x === 8 && y === 5);
    const rng = sequenceRng([0.99]); // accuracy fails

    const result = resolveThrowLanding(trajectory, 3, 5, 0, onlyLandingOpen, rng);
    expect(result.x).toBe(8);
    expect(result.y).toBe(5);
    expect(result.accurate).toBe(false);
  });
});
