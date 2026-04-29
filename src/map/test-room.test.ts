import type { TileId } from '@/types/tile';

import { describe, expect, it } from 'vitest';

import { generateTestRoom } from '@/map/test-room';

describe('generateTestRoom', () => {
  it('creates floor interior with wall border', () => {
    const map = generateTestRoom(10, 8);

    for (let x = 0; x < 10; x++) {
      expect(map.tiles[0][x].tileId).toBe('basalt_wall' as TileId);
      expect(map.tiles[7][x].tileId).toBe('basalt_wall' as TileId);
    }
    for (let y = 0; y < 8; y++) {
      expect(map.tiles[y][0].tileId).toBe('basalt_wall' as TileId);
      expect(map.tiles[y][9].tileId).toBe('basalt_wall' as TileId);
    }

    for (let y = 1; y < 7; y++) {
      for (let x = 1; x < 9; x++) {
        expect(map.tiles[y][x].tileId).toBe('flagstone_floor' as TileId);
      }
    }
  });

  it('sets a single room spanning the full map', () => {
    const map = generateTestRoom(20, 15);
    expect(map.rooms).toHaveLength(1);
    expect(map.rooms[0]).toEqual({ x1: 0, x2: 20, y1: 0, y2: 15 });
  });

  it('has correct dimensions', () => {
    const map = generateTestRoom(30, 25);
    expect(map.width).toBe(30);
    expect(map.height).toBe(25);
  });
});
