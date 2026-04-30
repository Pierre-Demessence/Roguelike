import type { Generator } from './generator';
import type { Theme } from './theme';
import type { TileId } from '@/types/tile';

import { describe, expect, it } from 'vitest';

import { runPipeline } from './orchestrator';

const testTheme: Theme = {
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
};

function makeGenerator(overrides: Partial<Generator> = {}): Generator {
  return {
    id: 'test_gen',
    contract: { produces: ['Floor', 'StairsDown'], writeMode: 'paint-fresh', writes: ['Floor', 'StairsDown'] },
    run: (ctx) => {
      for (let y = 0; y < ctx.height; y++) {
        for (let x = 0; x < ctx.width; x++) {
          ctx.grid[y][x] = { role: 'Floor' };
        }
      }
      ctx.grid[0][0] = { role: 'StairsDown' };
    },
    ...overrides,
  };
}

describe('runPipeline', () => {
  it('produces a tile grid from a single Floor step', () => {
    const result = runPipeline({
      height: 3,
      seed: 42,
      steps: [makeGenerator()],
      theme: testTheme,
      width: 3,
    });
    if ('error' in result)
      throw new Error(`Unexpected error: ${result.error}`);

    expect(result.tiles.length).toBe(3);
    expect(result.spawn.x).toBe(1);
    expect(result.spawn.y).toBe(0);
    expect(result.stairs.x).toBe(0);
    expect(result.stairs.y).toBe(0);
  });

  it('returns error when no Floor cell exists', () => {
    const result = runPipeline({
      height: 2,
      seed: 1,
      steps: [],
      theme: testTheme,
      width: 2,
    });
    expect('error' in result).toBe(true);
    if ('error' in result) {
      expect(result.error).toContain('Floor');
    }
  });

  it('fails when a step requires a missing role', () => {
    const gen: Generator = {
      id: 'needs_door',
      contract: { requires: ['Door'], writeMode: 'overlay', writes: ['Floor'] },
      run: () => {},
    };
    const result = runPipeline({
      height: 2,
      seed: 1,
      steps: [gen],
      theme: testTheme,
      width: 2,
    });
    expect('error' in result).toBe(true);
    if ('error' in result) {
      expect(result.error).toContain('Door');
    }
  });

  it('fails when produces contract is violated', () => {
    const liar: Generator = {
      id: 'liar',
      contract: { produces: ['Floor'], writeMode: 'paint-fresh', writes: ['Floor'] },
      run: () => {},
    };
    const result = runPipeline({
      height: 2,
      seed: 1,
      steps: [liar],
      theme: testTheme,
      width: 2,
    });
    expect('error' in result).toBe(true);
  });

  it('places stairs and extracts correct position', () => {
    const gen: Generator = {
      id: 'stairs_gen',
      contract: { produces: ['Floor', 'StairsDown'], writeMode: 'paint-fresh', writes: ['Floor', 'StairsDown'] },
      run: (ctx) => {
        for (let y = 0; y < ctx.height; y++) {
          for (let x = 0; x < ctx.width; x++)
            ctx.grid[y][x] = { role: 'Floor' };
        }
        ctx.grid[1][2] = { role: 'StairsDown' };
      },
    };
    const result = runPipeline({
      height: 3,
      seed: 7,
      steps: [gen],
      theme: testTheme,
      width: 3,
    });
    if ('error' in result)
      throw new Error(`Unexpected error: ${result.error}`);

    expect(result.stairs).toEqual({ x: 2, y: 1 });
    expect(result.spawn).toEqual({ x: 0, y: 0 });
  });

  it('is deterministic from seed', () => {
    const step = makeGenerator();
    const config = { height: 4, seed: 123, steps: [step], theme: testTheme, width: 4 };

    const a = runPipeline(config);
    const b = runPipeline(config);
    expect(a).toEqual(b);
  });
});
