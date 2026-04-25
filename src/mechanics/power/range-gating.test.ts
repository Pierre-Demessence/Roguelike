import type { Gated } from './range-gating';

import { describe, expect, it } from 'vitest';

import { isAvailable, pickWeighted, poolForFloor, resolvedWeight } from './range-gating';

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

describe('pickweighted', () => {
  it('returns null for an empty pool', () => {
    expect(pickWeighted([], rngFromSeed(1))).toBeNull();
  });

  it('returns null when total weight is non-positive', () => {
    const pool: NamedGated[] = [
      { id: 'a', spawnWeight: 0 },
      { id: 'b', spawnWeight: -1 },
      { id: 'c', spawnWeight: Number.NaN },
    ];
    expect(pickWeighted(pool, rngFromSeed(1))).toBeNull();
  });

  it('picks the only entry when pool has one item', () => {
    const pool: NamedGated[] = [{ id: 'solo' }];
    expect(pickWeighted(pool, rngFromSeed(1))?.id).toBe('solo');
  });

  it('treats undefined spawnWeight as 1 (uniform)', () => {
    const pool: NamedGated[] = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    const counts: Record<string, number> = { a: 0, b: 0, c: 0 };
    const rng = rngFromSeed(42);
    for (let i = 0; i < 3000; i++) {
      const pick = pickWeighted(pool, rng)!;
      counts[pick.id]++;
    }
    for (const id of ['a', 'b', 'c']) {
      expect(counts[id]).toBeGreaterThan(800);
      expect(counts[id]).toBeLessThan(1200);
    }
  });

  it('respects spawnWeight ratios', () => {
    const pool: NamedGated[] = [
      { id: 'rare', spawnWeight: 1 },
      { id: 'common', spawnWeight: 9 },
    ];
    const counts: Record<string, number> = { common: 0, rare: 0 };
    const rng = rngFromSeed(123);
    for (let i = 0; i < 5000; i++) {
      const pick = pickWeighted(pool, rng)!;
      counts[pick.id]++;
    }
    expect(counts.common).toBeGreaterThan(counts.rare * 6);
    expect(counts.common).toBeLessThan(counts.rare * 14);
  });

  it('skips zero-weight entries within a mixed pool', () => {
    const pool: NamedGated[] = [
      { id: 'zero', spawnWeight: 0 },
      { id: 'one', spawnWeight: 1 },
      { id: 'neg', spawnWeight: -5 },
    ];
    const rng = rngFromSeed(7);
    for (let i = 0; i < 100; i++) {
      expect(pickWeighted(pool, rng)?.id).toBe('one');
    }
  });

  it('is deterministic given a seeded rng', () => {
    const pool: NamedGated[] = [
      { id: 'a', spawnWeight: 2 },
      { id: 'b', spawnWeight: 3 },
      { id: 'c', spawnWeight: 5 },
    ];
    const a = Array.from({ length: 20 }, (_, i) => pickWeighted(pool, rngFromSeed(99 + i))?.id);
    const b = Array.from({ length: 20 }, (_, i) => pickWeighted(pool, rngFromSeed(99 + i))?.id);
    expect(a).toEqual(b);
  });
});
