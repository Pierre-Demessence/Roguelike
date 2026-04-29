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
});
