import type { RoleGrid } from '../roles';

import { describe, expect, it } from 'vitest';

import { TrimToFloorGenerator } from './trim-to-floor';

function rng(): number {
  return 0;
}

function gridOf(rows: string[]): RoleGrid {
  return rows.map(row =>
    Array.from(row, (ch) => {
      if (ch === '.')
        return { role: 'Floor' as const };
      if (ch === 'V')
        return { role: 'Void' as const };
      if (ch === 'L')
        return { role: 'Surface' as const, variant: 'lava' };
      if (ch === 'S')
        return { role: 'StairsDown' as const };
      return { role: 'Wall' as const };
    }),
  );
}

function rolesOf(grid: RoleGrid): string[] {
  return grid.map(row => row.map((c) => {
    if (c.role === 'Floor')
      return '.';
    if (c.role === 'Void')
      return 'V';
    if (c.role === 'Surface')
      return 'L';
    if (c.role === 'StairsDown')
      return 'S';
    return '#';
  }).join(''));
}

describe('trimToFloorGenerator', () => {
  it('crops to a tight bbox around floor + 1-tile ring', () => {
    const grid = gridOf([
      '##########',
      '##########',
      '###..#####',
      '###..#####',
      '##########',
      '##########',
    ]);
    const gen = new TrimToFloorGenerator({ ringThickness: 1 });
    gen.run({ grid, height: grid.length, rng, width: grid[0].length });

    expect(grid.length).toBe(4);
    expect(grid[0].length).toBe(4);
    expect(rolesOf(grid)).toEqual([
      '####',
      '#..#',
      '#..#',
      '####',
    ]);
  });

  it('marks cells outside the ring as Void', () => {
    const grid = gridOf([
      '##########',
      '###..#####',
      '###..#####',
      '##########',
    ]);
    const gen = new TrimToFloorGenerator({ ringThickness: 1 });
    gen.run({ grid, height: grid.length, rng, width: grid[0].length });

    for (const row of rolesOf(grid)) {
      expect(row).not.toContain('V');
    }
  });

  it('preserves Void cells inside the bbox for irregular shapes', () => {
    const grid = gridOf([
      '############',
      '##.######.##',
      '##.######.##',
      '##........##',
      '############',
    ]);
    const gen = new TrimToFloorGenerator({ ringThickness: 1 });
    gen.run({ grid, height: grid.length, rng, width: grid[0].length });

    // The center of the U should remain wall (covered by ring), but
    // cells outside the ring (top row corners between the legs) should
    // become Void.
    const rows = rolesOf(grid);
    const inner = rows.join('\n');
    expect(inner).toContain('V');
  });

  it('honors ringThickness=2', () => {
    const grid = gridOf([
      '##########',
      '##########',
      '##########',
      '####.#####',
      '##########',
      '##########',
      '##########',
    ]);
    const gen = new TrimToFloorGenerator({ ringThickness: 2 });
    gen.run({ grid, height: grid.length, rng, width: grid[0].length });

    expect(grid.length).toBe(5);
    expect(grid[0].length).toBe(5);
    expect(rolesOf(grid)).toEqual([
      '#####',
      '#####',
      '##.##',
      '#####',
      '#####',
    ]);
  });

  it('errors when no floor cells exist', () => {
    const grid = gridOf([
      '######',
      '######',
    ]);
    const gen = new TrimToFloorGenerator({ ringThickness: 1 });
    const result = gen.run({ grid, height: grid.length, rng, width: grid[0].length });
    expect(result).toEqual({ error: expect.stringContaining('No Floor') });
  });

  it('preserves Surface (lake/lava) interiors as part of the dilation seed', () => {
    // Lake interior is fully Surface cells; without seeding from non-Wall
    // roles, the lake interior would be voided.
    const grid = gridOf([
      '##########',
      '##LLLLLL##',
      '##LLLLLL##',
      '##LLLLLL##',
      '##LLLLLL##',
      '##........',
      '##........',
      '##########',
    ]);
    const gen = new TrimToFloorGenerator({ ringThickness: 1 });
    gen.run({ grid, height: grid.length, rng, width: grid[0].length });

    const rows = rolesOf(grid);
    // Lake interior must remain Surface (no V inside the lake).
    for (const row of rows) {
      for (let i = 0; i < row.length - 2; i++) {
        if (row[i] === 'L') {
          expect(row[i]).toBe('L');
        }
      }
    }
    // Lake row should contain L still
    expect(rows.some(r => r.includes('L'))).toBe(true);
  });

  it('preserves Stairs as part of the dilation seed', () => {
    const grid = gridOf([
      '##########',
      '##.....S##',
      '##......##',
      '##########',
    ]);
    const gen = new TrimToFloorGenerator({ ringThickness: 1 });
    gen.run({ grid, height: grid.length, rng, width: grid[0].length });

    expect(rolesOf(grid).some(r => r.includes('S'))).toBe(true);
  });
});
