import { describe, expect, it } from 'vitest';

import { deriveSeed, floorSeed, SEED_DOMAIN, turnRng } from './seed';

describe('deriveSeed', () => {
  it('is stable for fixed inputs', () => {
    expect(deriveSeed(1234, SEED_DOMAIN.floor, 1)).toBe(2164957082);
    expect(deriveSeed(0, SEED_DOMAIN.turn, 7, 9)).toBe(2561121296);
  });

  it('returns an unsigned 32-bit integer', () => {
    for (const seed of [0, 1, -1, 0xFFFFFFFF, 123456789]) {
      const derived = deriveSeed(seed, SEED_DOMAIN.floor, 3);
      expect(Number.isInteger(derived)).toBe(true);
      expect(derived).toBeGreaterThanOrEqual(0);
      expect(derived).toBeLessThanOrEqual(0xFFFFFFFF);
    }
  });

  it('gives unrelated seeds to neighbouring parts', () => {
    expect(deriveSeed(1, SEED_DOMAIN.floor, 3)).not.toBe(deriveSeed(1, SEED_DOMAIN.floor, 4));
    expect(deriveSeed(1, SEED_DOMAIN.floor, 3)).not.toBe(deriveSeed(2, SEED_DOMAIN.floor, 3));
  });

  it('separates domains and part order', () => {
    expect(deriveSeed(1, SEED_DOMAIN.floor, 3)).not.toBe(deriveSeed(1, SEED_DOMAIN.turn, 3));
    expect(deriveSeed(1, 2, 3)).not.toBe(deriveSeed(1, 3, 2));
  });

  it('floorSeed derives from the floor domain', () => {
    expect(floorSeed(99, 5)).toBe(deriveSeed(99, SEED_DOMAIN.floor, 5));
  });
});

describe('turnRng', () => {
  const draw = (rng: () => number): number[] => Array.from({ length: 5 }, () => rng());

  it('replays the same sequence for the same seed and turn', () => {
    expect(draw(turnRng(42, 10))).toEqual(draw(turnRng(42, 10)));
  });

  it('gives a different sequence for the next turn', () => {
    expect(draw(turnRng(42, 10))).not.toEqual(draw(turnRng(42, 11)));
  });

  it('stays within [0, 1)', () => {
    for (const value of draw(turnRng(7, 0))) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});
