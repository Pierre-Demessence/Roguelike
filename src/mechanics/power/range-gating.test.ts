import type { Gated } from './range-gating';

import { describe, expect, it } from 'vitest';

import { isAvailable, poolForFloor, resolvedWeight } from './range-gating';

interface NamedGated extends Gated {
  id: string;
}

const ITEMS: readonly NamedGated[] = [
  { id: 'always' },
  { id: 'early', maxD: 5 },
  { id: 'late', minD: 10 },
  { id: 'mid', maxD: 12, minD: 3 },
  { id: 'fire', themes: ['fire'] },
  { id: 'cold', themes: ['cold'] },
  { id: 'fire-cold', themes: ['fire', 'cold'] },
  { id: 'zero', spawnWeight: 0 },
  { id: 'negative', spawnWeight: -1 },
  { id: 'nan', spawnWeight: Number.NaN },
];

const ids = (xs: readonly NamedGated[]): string[] => xs.map(x => x.id);

describe('isavailable', () => {
  it('passes entries with no gating fields at any D', () => {
    expect(isAvailable({}, 0)).toBe(true);
    expect(isAvailable({}, 100)).toBe(true);
  });

  it('respects mind as inclusive lower bound', () => {
    expect(isAvailable({ minD: 5 }, 4.999)).toBe(false);
    expect(isAvailable({ minD: 5 }, 5)).toBe(true);
    expect(isAvailable({ minD: 5 }, 5.001)).toBe(true);
  });

  it('respects maxd as inclusive upper bound', () => {
    expect(isAvailable({ maxD: 5 }, 5)).toBe(true);
    expect(isAvailable({ maxD: 5 }, 5.001)).toBe(false);
  });

  it('passes when no theme is requested even if themes are declared', () => {
    expect(isAvailable({ themes: ['fire'] }, 1)).toBe(true);
  });

  it('passes theme-agnostic entries when a theme is requested', () => {
    expect(isAvailable({}, 1, 'fire')).toBe(true);
  });

  it('filters by theme membership when a theme is requested', () => {
    expect(isAvailable({ themes: ['fire'] }, 1, 'fire')).toBe(true);
    expect(isAvailable({ themes: ['fire'] }, 1, 'cold')).toBe(false);
    expect(isAvailable({ themes: ['fire', 'cold'] }, 1, 'cold')).toBe(true);
  });
});

describe('resolvedweight', () => {
  it('defaults to 1 when undefined', () => {
    expect(resolvedWeight({})).toBe(1);
  });

  it('returns the declared weight when positive', () => {
    expect(resolvedWeight({ spawnWeight: 0.5 })).toBe(0.5);
    expect(resolvedWeight({ spawnWeight: 7 })).toBe(7);
  });

  it('clamps negative and nan to 0', () => {
    expect(resolvedWeight({ spawnWeight: -1 })).toBe(0);
    expect(resolvedWeight({ spawnWeight: Number.NaN })).toBe(0);
  });
});

describe('poolforfloor', () => {
  it('returns an empty array for an empty pool', () => {
    expect(poolForFloor([], 1)).toEqual([]);
  });

  it('keeps always-available entries at any D and excludes zero-weight entries', () => {
    const out = poolForFloor(ITEMS, 1);
    expect(ids(out)).toContain('always');
    expect(ids(out)).not.toContain('zero');
    expect(ids(out)).not.toContain('negative');
    expect(ids(out)).not.toContain('nan');
  });

  it('excludes entries below mind and above maxd', () => {
    const lowD = poolForFloor(ITEMS, 1);
    expect(ids(lowD)).toContain('early');
    expect(ids(lowD)).not.toContain('late');
    expect(ids(lowD)).not.toContain('mid');

    const highD = poolForFloor(ITEMS, 15);
    expect(ids(highD)).not.toContain('early');
    expect(ids(highD)).toContain('late');
    expect(ids(highD)).not.toContain('mid');

    const midD = poolForFloor(ITEMS, 6);
    expect(ids(midD)).toContain('mid');
    expect(ids(midD)).not.toContain('early');
    expect(ids(midD)).not.toContain('late');
  });

  it('filters by theme when one is provided', () => {
    const fireOnly = poolForFloor(ITEMS, 1, 'fire');
    expect(ids(fireOnly)).toContain('fire');
    expect(ids(fireOnly)).toContain('fire-cold');
    expect(ids(fireOnly)).toContain('always');
    expect(ids(fireOnly)).not.toContain('cold');
  });

  it('returns a new array (not the input reference)', () => {
    const out = poolForFloor(ITEMS, 1);
    expect(out).not.toBe(ITEMS);
  });
});
