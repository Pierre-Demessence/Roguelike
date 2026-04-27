import type { SavedMapData } from '@/persistence/save-load';

import { describe, expect, it } from 'vitest';

import { GameMap } from '@/map/game-map';
import { TileMaterialId, TileType } from '@/types';

describe('gameMap tile visuals', () => {
  it('assigns default terrain materials by tile type', () => {
    const map = new GameMap(3, 3);
    map.setTile(1, 1, TileType.Floor);
    map.setTile(2, 2, TileType.StairsDown);

    expect(map.tiles[0][0].materialId).toBe(TileMaterialId.Basalt);
    expect(map.tiles[1][1].materialId).toBe(TileMaterialId.Flagstone);
    expect(map.tiles[2][2].materialId).toBe(TileMaterialId.Stairs);
  });

  it('persists tile material ids and visual seeds', () => {
    const map = new GameMap(2, 2);
    map.setTile(1, 1, TileType.Floor, { materialId: TileMaterialId.Marble, visualSeed: 123 });
    map.tiles[1][1].explored = true;

    const saved = map.toJSON();
    expect(saved.tiles[1][1]).toEqual({
      explored: true,
      materialId: TileMaterialId.Marble,
      type: TileType.Floor,
      visualSeed: 123,
    });

    const loaded = GameMap.fromJSON(saved);
    expect(loaded.tiles[1][1]).toMatchObject({
      explored: true,
      materialId: TileMaterialId.Marble,
      type: TileType.Floor,
      visualSeed: 123,
    });
  });

  it('infers visual defaults for older saves', () => {
    const saved: SavedMapData = {
      height: 1,
      rooms: [],
      tiles: [[{ explored: true, type: TileType.Floor }]],
      width: 1,
    };

    const loaded = GameMap.fromJSON(saved);

    expect(loaded.tiles[0][0].materialId).toBe(TileMaterialId.Flagstone);
    expect(Number.isInteger(loaded.tiles[0][0].visualSeed)).toBe(true);
  });
});
