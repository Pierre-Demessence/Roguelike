import type { RandomFn } from '@pierre/ecs/modules/rng';

import { makeSeededRng } from '@pierre/ecs/modules/rng';

/**
 * Namespaces for `deriveSeed`, so two streams built from the same numbers
 * (floor 3 and turn 3) never share a seed.
 */
export const SEED_DOMAIN = {
  floor: 1,
  population: 2,
  turn: 3,
  visual: 4,
} as const;

/** murmur3 32-bit finalizer: every input bit flips each output bit with probability 1/2. */
function fmix32(input: number): number {
  let h = input >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85EBCA6B);
  h ^= h >>> 13;
  h = Math.imul(h, 0xC2B2AE35);
  h ^= h >>> 16;
  return h >>> 0;
}

/**
 * Derives an independent u32 seed from a parent seed and integer parts.
 * The finalizer runs after each part, so neighbouring inputs (floor 3 and
 * floor 4) give unrelated seeds, and the order of parts matters.
 */
export function deriveSeed(seed: number, ...parts: number[]): number {
  let h = seed >>> 0;
  for (const part of parts)
    h = fmix32((Math.imul(h, 0x01000193) ^ (part >>> 0)) + 0x9E3779B9);
  return h;
}

export function floorSeed(worldSeed: number, level: number): number {
  return deriveSeed(worldSeed, SEED_DOMAIN.floor, level);
}

/**
 * The rolls of one tick. Saves happen between ticks, so `(worldSeed, turnNumber)`
 * is the whole RNG state of a run and nothing extra is persisted.
 */
export function turnRng(worldSeed: number, turnNumber: number): RandomFn {
  return makeSeededRng(deriveSeed(worldSeed, SEED_DOMAIN.turn, turnNumber));
}

/** Draws the seed of a new run: the one gameplay `Math.random` call. */
export function createRunSeed(): number {
  // eslint-disable-next-line no-restricted-properties -- a new run has no seed to derive from; every later roll derives from this one
  return Math.floor(Math.random() * 0x100000000);
}
