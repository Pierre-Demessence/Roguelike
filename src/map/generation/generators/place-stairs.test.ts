import type { RoleGrid } from '../roles';

import { describe, expect, it } from 'vitest';

import { PlaceStairsGenerator } from './place-stairs';

function makeFloorGrid(w: number, h: number): { grid: RoleGrid; rng: () => number } {
  let state = 42;
  const rng = () => {
    state = (state * 16807 + 0) % 2147483647;
    return (state - 1) / 2147483646;
  };
  const grid: RoleGrid = Array.from({ length: h }, () =>
    Array.from({ length: w }, () => ({ role: 'Floor' as const })));
  return { grid, rng };
}

describe('placeStairsGenerator', () => {
  it('places exactly one StairsDown cell on a Floor grid', () => {
    const { grid, rng } = makeFloorGrid(10, 10);
    const gen = new PlaceStairsGenerator();
    gen.run({ grid, height: 10, rng, width: 10 });

    let stairsCount = 0;
    let floorCount = 0;
    for (const row of grid) {
      for (const cell of row) {
        if (cell.role === 'StairsDown')
          stairsCount++;
        if (cell.role === 'Floor')
          floorCount++;
      }
    }
    expect(stairsCount).toBe(1);
    expect(floorCount).toBe(99);
  });

  it('placement falls on what was a Floor cell', () => {
    const { grid, rng } = makeFloorGrid(5, 5);
    const gen = new PlaceStairsGenerator();
    gen.run({ grid, height: 5, rng, width: 5 });

    let stairsPos: { x: number; y: number } | null = null;
    for (let y = 0; y < 5; y++) {
      for (let x = 0; x < 5; x++) {
        if (grid[y][x].role === 'StairsDown')
          stairsPos = { x, y };
      }
    }
    expect(stairsPos).not.toBeNull();
  });

  it('does nothing when no Floor exists', () => {
    const grid: RoleGrid = Array.from({ length: 3 }, () =>
      Array.from({ length: 3 }, () => ({ role: 'Wall' as const })));
    let state = 42;
    const rng = () => {
      state = (state * 16807 + 0) % 2147483647;
      return (state - 1) / 2147483646;
    };

    const gen = new PlaceStairsGenerator();
    gen.run({ grid, height: 3, rng, width: 3 });

    for (const row of grid) {
      for (const cell of row) {
        expect(cell.role).not.toBe('StairsDown');
      }
    }
  });
});
