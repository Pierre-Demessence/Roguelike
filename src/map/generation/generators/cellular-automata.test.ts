import type { RoleGrid } from '../roles';

import { describe, expect, it } from 'vitest';

import { CellularAutomataGenerator } from './cellular-automata';

function makeCtx(width: number, height: number): { grid: RoleGrid; rng: () => number } {
  let seed = 42;
  const rng = () => {
    seed = (seed * 16807 + 0) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const grid: RoleGrid = Array.from({ length: height }, () =>
    Array.from({ length: width }, () => ({ role: 'Wall' as const })));
  return { grid, rng };
}

describe('cellularAutomataGenerator', () => {
  it('produces both walls and floors', () => {
    const gen = new CellularAutomataGenerator({ fillProbability: 0.45, iterations: 4 });
    const { grid, rng } = makeCtx(40, 30);
    gen.run({ grid, height: 30, rng, width: 40 });

    let floors = 0;
    let walls = 0;
    for (const row of grid) {
      for (const cell of row) {
        if (cell.role === 'Floor')
          floors++;
        if (cell.role === 'Wall')
          walls++;
      }
    }

    expect(floors).toBeGreaterThan(100);
    expect(walls).toBeGreaterThan(100);
  });

  it('maintains wall border', () => {
    const gen = new CellularAutomataGenerator({ fillProbability: 0.5, iterations: 3 });
    const { grid, rng } = makeCtx(20, 20);
    gen.run({ grid, height: 20, rng, width: 20 });

    for (let x = 0; x < 20; x++) {
      expect(grid[0][x].role).toBe('Wall');
      expect(grid[19][x].role).toBe('Wall');
    }
    for (let y = 0; y < 20; y++) {
      expect(grid[y][0].role).toBe('Wall');
      expect(grid[y][19].role).toBe('Wall');
    }
  });

  it('is deterministic from seed', () => {
    const genA = new CellularAutomataGenerator({ fillProbability: 0.45, iterations: 4 });
    const ctxA = makeCtx(30, 20);
    genA.run({ ...ctxA, height: 20, width: 30 });

    const genB = new CellularAutomataGenerator({ fillProbability: 0.45, iterations: 4 });
    const ctxB = makeCtx(30, 20);
    genB.run({ ...ctxB, height: 20, width: 30 });

    for (let y = 0; y < 20; y++) {
      for (let x = 0; x < 30; x++)
        expect(ctxA.grid[y][x].role).toBe(ctxB.grid[y][x].role);
    }
  });
});
