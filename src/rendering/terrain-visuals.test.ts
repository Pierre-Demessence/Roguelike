import type { LoadedSpriteSource } from './sprite-config';
import type { Tile } from '@/types';

import { describe, expect, it } from 'vitest';

import { TileMaterialId, TileType } from '@/types';

import { resolveTerrainSpriteKey, terrainSeedUnit } from './terrain-visuals';

const canvas = {} as HTMLCanvasElement;

function floorTile(visualSeed: number): Tile {
  return {
    blocked: false,
    blocksSight: false,
    explored: true,
    materialId: TileMaterialId.Flagstone,
    type: TileType.Floor,
    visible: true,
    visualSeed,
  };
}

function source(keys: string[]): LoadedSpriteSource {
  return {
    autotile: {},
    spriteRefs: {},
    spriteRules: [],
    sprites: Object.fromEntries(keys.map(key => [key, canvas])),
    terrainVariants: {
      floor: [
        { spriteKey: 'floor', weight: 80 },
        { spriteKey: 'floor-stones', weight: 10 },
        { spriteKey: 'floor-cracked', weight: 10 },
      ],
    },
  };
}

describe('terrainSeedUnit', () => {
  it('maps uint32 seeds into the open 0..1 range', () => {
    expect(terrainSeedUnit(0)).toBeGreaterThan(0);
    expect(terrainSeedUnit(0xFFFFFFFF)).toBeLessThan(1);
  });
});

describe('resolveTerrainSpriteKey', () => {
  it('selects weighted terrain variants from the tile visual seed', () => {
    const spriteSource = source(['floor', 'floor-stones', 'floor-cracked']);

    expect(resolveTerrainSpriteKey(spriteSource, floorTile(0))).toBe('floor');
    expect(resolveTerrainSpriteKey(spriteSource, floorTile(Math.floor(0x100000000 * 0.85)))).toBe('floor-stones');
    expect(resolveTerrainSpriteKey(spriteSource, floorTile(Math.floor(0x100000000 * 0.95)))).toBe('floor-cracked');
  });

  it('ignores variants whose sprites are unavailable', () => {
    const spriteSource = source(['floor']);

    expect(resolveTerrainSpriteKey(spriteSource, floorTile(Math.floor(0x100000000 * 0.95)))).toBe('floor');
  });

  it('accepts material-tinted variant sprites as available', () => {
    const spriteSource = source(['floor-flagstone', 'floor-stones-flagstone']);

    expect(resolveTerrainSpriteKey(spriteSource, floorTile(Math.floor(0x100000000 * 0.9)))).toBe('floor-stones');
  });
});
