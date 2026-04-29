import type { RoleGrid } from '../roles';

import { describe, expect, it } from 'vitest';

import { LakeGenerator } from './lake';

function makeCtx(width: number, height: number): { grid: RoleGrid; rng: () => number } {
  let seed = 99;
  const rng = () => {
    seed = (seed * 16807 + 0) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const grid: RoleGrid = Array.from({ length: height }, () =>
    Array.from({ length: width }, () => ({ role: 'Floor' as const })));
  return { grid, rng };
}

describe('lakeGenerator', () => {
  it('creates a contiguous patch of Surface cells', () => {
    const gen = new LakeGenerator({ sizeRatio: 0.1, surface: 'lava' });
    const { grid, rng } = makeCtx(20, 20);
    gen.run({ grid, height: 20, rng, width: 20 });

    let surface = 0;
    for (const row of grid) {
      for (const cell of row) {
        if (cell.role === 'Surface')
          surface++;
      }
    }

    expect(surface).toBeGreaterThan(0);
    expect(surface).toBeLessThanOrEqual(80); // 0.1 * 400 = 40, but BFS may overshoot slightly
  });

  it('sets the correct variant on Surface cells', () => {
    const gen = new LakeGenerator({ sizeRatio: 0.05, surface: 'lava' });
    const { grid, rng } = makeCtx(10, 10);
    gen.run({ grid, height: 10, rng, width: 10 });

    for (const row of grid) {
      for (const cell of row) {
        if (cell.role === 'Surface') {
          expect(cell.variant).toBe('lava');
        }
      }
    }
  });

  it('produces only blob47-coverable masks on liquid cells (lake invariant)', () => {
    // The blob47-partial-rotate sheet covers 38 of 47 canonical masks.
    // After lake smoothing, every Surface cell must land on one of those
    // covered patterns. We sample many seeds to stress-test.
    const coveredMasks = computeCoveredBlob47Masks();
    for (let seed = 1; seed <= 25; seed++) {
      const gen = new LakeGenerator({ sizeRatio: 0.2, surface: 'water' });
      const { grid, rng } = makeCtxSeeded(30, 30, seed);
      gen.run({ grid, height: 30, rng, width: 30 });

      const isLake = (x: number, y: number) =>
        x >= 0 && x < 30 && y >= 0 && y < 30 && grid[y][x].role === 'Surface';

      for (let y = 0; y < 30; y++) {
        for (let x = 0; x < 30; x++) {
          if (!isLake(x, y))
            continue;
          const mask = computeBlob47Mask(x, y, isLake);
          expect(coveredMasks.has(mask), `seed=${seed} (${x},${y}) mask=${mask}`).toBe(true);
        }
      }
    }
  });
});

function makeCtxSeeded(width: number, height: number, seed: number) {
  let s = seed;
  const rng = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  const grid: RoleGrid = Array.from({ length: height }, () =>
    Array.from({ length: width }, () => ({ role: 'Floor' as const })));
  return { grid, rng };
}

function computeBlob47Mask(x: number, y: number, isLake: (x: number, y: number) => boolean): number {
  let mask = 0;
  const n = isLake(x, y - 1);
  const e = isLake(x + 1, y);
  const s = isLake(x, y + 1);
  const w = isLake(x - 1, y);
  if (n)
    mask |= 1;
  if (e)
    mask |= 2;
  if (s)
    mask |= 4;
  if (w)
    mask |= 8;
  if (n && e && isLake(x + 1, y - 1))
    mask |= 16;
  if (s && e && isLake(x + 1, y + 1))
    mask |= 32;
  if (s && w && isLake(x - 1, y + 1))
    mask |= 64;
  if (n && w && isLake(x - 1, y - 1))
    mask |= 128;
  return mask;
}

function computeCoveredBlob47Masks(): Set<number> {
  // The 9 authored roles, expressed as (cardinals, corners) pairs.
  const roles: { cards: number; corners: number }[] = [
    { cards: 0b0100, corners: 0b0000 }, // edge S
    { cards: 0b0101, corners: 0b0000 }, // pipeV
    { cards: 0b0110, corners: 0b0000 }, // corner SE
    { cards: 0b0110, corners: 0b0010 }, // cornerFull SE
    { cards: 0b0111, corners: 0b0000 }, // tjunction NES
    { cards: 0b0111, corners: 0b0011 }, // tjunctionFull NES + NE+SE
    { cards: 0b1111, corners: 0b0000 }, // interiorBare
    { cards: 0b1111, corners: 0b0111 }, // interior3 (missing NW)
    { cards: 0b1111, corners: 0b1111 }, // interiorFull
  ];
  const covered = new Set<number>();
  const rotL4 = (n: number) => ((n << 1) | (n >> 3)) & 0x0F;
  for (const { cards, corners } of roles) {
    let c = cards;
    let cn = corners;
    for (let i = 0; i < 4; i++) {
      covered.add(c | (cn << 4));
      c = rotL4(c);
      cn = rotL4(cn);
    }
  }
  return covered;
}
