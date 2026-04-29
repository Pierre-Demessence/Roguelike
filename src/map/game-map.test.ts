import type { SavedMapData } from '@/persistence/save-load';
import type { TileId } from '@/types/tile';

import { describe, expect, it } from 'vitest';

import { GameMap } from '@/map/game-map';

describe('gameMap tile visuals', () => {
  it('assigns default tileIds', () => {
    const map = new GameMap(3, 3);
    map.setTile(1, 1, 'flagstone_floor' as TileId);
    map.setTile(2, 2, 'stairs_down' as TileId);

    expect(map.tiles[0][0].tileId).toBe('basalt_wall' as TileId);
    expect(map.tiles[1][1].tileId).toBe('flagstone_floor' as TileId);
    expect(map.tiles[2][2].tileId).toBe('stairs_down' as TileId);
  });

  it('persists tile visual seeds', () => {
    const map = new GameMap(2, 2);
    map.setTile(1, 1, 'flagstone_floor' as TileId, { visualSeed: 123 });
    map.tiles[1][1].explored = true;

    const saved = map.toJSON();
    expect(saved.tiles[1][1]).toEqual({
      explored: true,
      tileId: 'flagstone_floor',
      visualSeed: 123,
    });

    const loaded = GameMap.fromJSON(saved);
    expect(loaded.tiles[1][1]).toMatchObject({
      explored: true,
      tileId: 'flagstone_floor',
      visualSeed: 123,
    });
  });

  it('infers visual defaults for older saves', () => {
    const saved: SavedMapData = {
      height: 1,
      rooms: [],
      tiles: [[{ explored: true, tileId: 'flagstone_floor', visualSeed: undefined! }]],
      width: 1,
    };

    const loaded = GameMap.fromJSON(saved);

    expect(loaded.tiles[0][0].tileId).toBe('flagstone_floor' as TileId);
    expect(Number.isInteger(loaded.tiles[0][0].visualSeed)).toBe(true);
  });
});
