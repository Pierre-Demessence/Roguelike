import type { ValidationInput } from './validation';
import type { TileId } from '@/types/tile';

import { describe, expect, it } from 'vitest';

import { validateGrid } from './validation';

function makeTiles(w: number, h: number, fill: TileId = 'flagstone_floor' as TileId): TileId[][] {
  return Array.from({ length: h }, () => Array.from<TileId>({ length: w }).fill(fill));
}

describe('validateGrid', () => {
  it('passes for a fully walkable grid', () => {
    const tiles = makeTiles(3, 3);
    const input: ValidationInput = {
      profile: { requireConnected: true, stairsReachable: 'always' },
      spawn: { x: 0, y: 0 },
      stairs: { x: 2, y: 2 },
      tiles,
    };
    expect(validateGrid(input)).toBeNull();
  });

  it('fails when a walkable cell is unreachable', () => {
    // Wall at (1,1) blocks access to (2,2)
    const tiles = makeTiles(3, 3);
    tiles[0][1] = 'basalt_wall' as TileId;
    tiles[1][0] = 'basalt_wall' as TileId;
    tiles[1][1] = 'basalt_wall' as TileId;
    tiles[2][1] = 'basalt_wall' as TileId;
    tiles[1][2] = 'basalt_wall' as TileId;

    const input: ValidationInput = {
      profile: { requireConnected: true },
      spawn: { x: 0, y: 0 },
      stairs: { x: 2, y: 2 },
      tiles,
    };
    const err = validateGrid(input);
    expect(err).not.toBeNull();
    expect(err!.code).toBe('not_connected');
  });

  it('fails when stairs unreachable', () => {
    const tiles = makeTiles(3, 3);
    tiles[1][0] = 'basalt_wall' as TileId;
    tiles[1][1] = 'basalt_wall' as TileId;
    tiles[1][2] = 'basalt_wall' as TileId;

    const input: ValidationInput = {
      profile: { requireConnected: false, stairsReachable: 'always' },
      spawn: { x: 0, y: 0 },
      stairs: { x: 2, y: 2 },
      tiles,
    };
    const err = validateGrid(input);
    expect(err).not.toBeNull();
    expect(err!.code).toBe('stairs_unreachable');
  });

  it('fails when walkable ratio is too low', () => {
    const tiles = makeTiles(4, 4, 'basalt_wall' as TileId);
    tiles[1][1] = 'flagstone_floor' as TileId;
    tiles[1][2] = 'flagstone_floor' as TileId;

    const input: ValidationInput = {
      profile: { minWalkableRatio: 0.5 },
      spawn: { x: 1, y: 1 },
      stairs: { x: 2, y: 1 },
      tiles,
    };
    expect(validateGrid(input)).not.toBeNull();
  });
});
