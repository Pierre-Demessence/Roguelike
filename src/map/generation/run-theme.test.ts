import type { TileId } from '@/types/tile';

import { describe, expect, it } from 'vitest';

import { runTheme } from './run-theme';
import { registerTheme } from './theme-registry';

import './generators/index';
import '@/content/themes/index';

describe('runTheme', () => {
  it('produces byte-equal output for same (seed, depth)', () => {
    const a = runTheme({ depth: 1, height: 40, seed: 555, themeId: 'stone-dungeon', width: 60 });
    const b = runTheme({ depth: 1, height: 40, seed: 555, themeId: 'stone-dungeon', width: 60 });

    if ('error' in a)
      throw new Error(`Run A failed: ${a.error}`);
    if ('error' in b)
      throw new Error(`Run B failed: ${b.error}`);

    expect(a.tiles).toEqual(b.tiles);
    expect(a.spawn).toEqual(b.spawn);
    expect(a.stairs).toEqual(b.stairs);
  });

  it('unknown theme id throws', () => {
    expect(() => runTheme({
      depth: 1,
      height: 30,
      seed: 1,
      themeId: 'nonexistent',
      width: 40,
    })).toThrow(/Unknown theme/);
  });

  it('exhausts retry budget on impossible validation', () => {
    // Register a theme where validation can never pass
    registerTheme({
      id: 'impossible_test',
      displayName: 'Impossible',
      loot: { entries: [] },
      monsters: { entries: [] },
      validation: { maxWalkableRatio: 0.99, minWalkableRatio: 0.99 },
      pipeline: [
        { params: { maxRooms: 4, roomMaxSize: 6, roomMinSize: 3 }, step: 'rooms_corridors' },
        { params: {}, step: 'place_stairs' },
      ],
      tileFor: {
        Floor: 'flagstone_floor' as TileId,
        StairsDown: 'stairs_down' as TileId,
        Wall: 'basalt_wall' as TileId,
      } as never,
    });

    const result = runTheme({
      depth: 1,
      height: 20,
      maxRegenerationAttempts: 4,
      seed: 7,
      themeId: 'impossible_test',
      width: 30,
    });

    expect('error' in result).toBe(true);
    if ('error' in result) {
      expect(result.error).toContain('exhausted');
    }
  });
});
