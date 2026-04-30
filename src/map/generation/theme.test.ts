import type { RoleGrid } from './roles';
import type { Theme } from './theme';
import type { TileId } from '@/types/tile';

import { describe, expect, it } from 'vitest';

import { applyTheme, resolveTile } from './theme';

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

function testTheme(overrides: Partial<Theme> = {}): Theme {
  return {
    id: 'test',
    displayName: 'Test',
    loot: { entries: [] },
    monsters: { entries: [] },
    pipeline: [],
    validation: { requireConnected: true },
    tileFor: {
      Decoration: { default: 'flagstone_floor' as TileId },
      Door: { default: 'oak_door_closed' as TileId },
      Floor: 'flagstone_floor' as TileId,
      StairsDown: 'stairs_down' as TileId,
      StairsUp: { default: 'flagstone_floor' as TileId },
      Surface: { default: 'flagstone_floor' as TileId },
      Vault: { default: 'flagstone_floor' as TileId },
      Void: 'void' as TileId,
      Wall: 'basalt_wall' as TileId,
    },
    ...overrides,
  };
}

describe('resolveTile', () => {
  it('returns a simple TileId binding', () => {
    const result = resolveTile('basalt_wall' as TileId, { role: 'Wall' });
    if ('error' in result)
      throw new Error(`Unexpected error: ${result.error}`);
    expect(result.tileId).toBe('basalt_wall');
  });

  it('weighted-picks from WeightedTiles', () => {
    // visualSeed 0 picks the first tile
    const binding = [
      { tile: 'basalt_wall' as TileId, weight: 80 },
      { tile: 'flagstone_floor' as TileId, weight: 20 },
    ];
    const result = resolveTile(binding, { role: 'Wall', visualSeed: 0 } as never);
    if ('error' in result)
      throw new Error(`Unexpected error: ${result.error}`);
    expect(result.tileId).toBe('basalt_wall');
  });

  it('variant-keyed: picks matching variant', () => {
    const binding = {
      default: 'flagstone_floor' as TileId,
      lava: 'lava' as TileId,
    };
    const result = resolveTile(binding, { role: 'Surface', variant: 'lava' });
    if ('error' in result)
      throw new Error(`Unexpected error: ${result.error}`);
    expect(result.tileId).toBe('lava');
  });

  it('variant-keyed: falls back to default', () => {
    const binding = {
      default: 'flagstone_floor' as TileId,
      lava: 'lava' as TileId,
    };
    const result = resolveTile(binding, { role: 'Surface', variant: 'water' });
    if ('error' in result)
      throw new Error(`Unexpected error: ${result.error}`);
    expect(result.tileId).toBe('flagstone_floor');
  });

  it('variant-keyed: errors when no variant and no default', () => {
    const binding = {
      chasm: 'chasm' as TileId,
      lava: 'lava' as TileId,
    } as never;
    const result = resolveTile(binding, { role: 'Surface', variant: 'water' });
    expect('error' in result).toBe(true);
  });
});

describe('applyTheme', () => {
  it('resolves a full grid', () => {
    const theme = testTheme();
    const grid = makeGrid(3, 2, 'Wall');
    grid[0][1] = { role: 'Floor' };

    const result = applyTheme(theme, grid);
    if ('error' in result)
      throw new Error(`Unexpected error: ${result.error}`);

    expect(result.tiles[0][0]).toBe('basalt_wall');
    expect(result.tiles[0][1]).toBe('flagstone_floor');
    expect(result.tiles[0][2]).toBe('basalt_wall');
  });

  it('returns error for role without a binding', () => {
    const theme = testTheme({
      tileFor: {
        Floor: 'flagstone_floor' as TileId,
        Wall: 'basalt_wall' as TileId,
      } as Theme['tileFor'],
    });
    const grid = makeGrid(1, 1, 'Door');
    const result = applyTheme(theme, grid);
    expect('error' in result).toBe(true);
    if ('error' in result) {
      expect(result.error).toContain('Door');
    }
  });
});
