import type { RoleGrid } from './roles';
import type { Theme } from './theme';
import type { TileId } from '@/types/tile';

import { describe, expect, it } from 'vitest';

import { applyTheme } from './theme';

function makeGrid(width: number, height: number, role: string): RoleGrid {
  const grid: RoleGrid = [];
  for (let y = 0; y < height; y++) {
    grid[y] = [];
    for (let x = 0; x < width; x++) {
      grid[y][x] = { role: role as never };
    }
  }
  return grid;
}

const testTheme: Theme = {
  id: 'test',
  rules: [
    {
      role: 'Wall',
      rules: [{ tileId: 'basalt_wall' as TileId, matches: () => true }],
    },
    {
      role: 'Floor',
      rules: [{ tileId: 'flagstone_floor' as TileId, matches: () => true }],
    },
  ],
};

describe('applyTheme', () => {
  it('matches cells to correct tile ids', () => {
    const grid = makeGrid(3, 2, 'Wall');
    grid[0][1] = { role: 'Floor' };

    const result = applyTheme(testTheme, grid);
    if ('error' in result)
      throw new Error(`Unexpected error: ${result.error}`);

    expect(result.tiles[0][0]).toBe('basalt_wall');
    expect(result.tiles[0][1]).toBe('flagstone_floor');
    expect(result.tiles[0][2]).toBe('basalt_wall');
    expect(result.tiles[1][0]).toBe('basalt_wall');
  });

  it('returns error for unmatched role', () => {
    const grid = makeGrid(1, 1, 'Door');
    const result = applyTheme(testTheme, grid);
    expect('error' in result).toBe(true);
    if ('error' in result) {
      expect(result.error).toContain('Door');
    }
  });

  it('returns error when first-match fails for all rules', () => {
    const pickyTheme: Theme = {
      id: 'picky',
      rules: [
        {
          role: 'Floor',
          rules: [{
            tileId: 'flagstone_floor' as TileId,
            matches: () => false,
          }],
        },
      ],
    };
    const grid = makeGrid(1, 1, 'Floor');
    const result = applyTheme(pickyTheme, grid);
    expect('error' in result).toBe(true);
    if ('error' in result) {
      expect(result.error).toContain('Floor');
    }
  });
});
