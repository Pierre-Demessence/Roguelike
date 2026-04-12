import type { Rect } from './game-map';

import { TileType } from '@/types';

import { GameMap } from './game-map';

export function generateTestRoom(width: number, height: number): GameMap {
  const map = new GameMap(width, height);

  const room: Rect = { x1: 0, x2: width, y1: 0, y2: height };
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      map.setTile(x, y, TileType.Floor);
    }
  }

  map.rooms.push(room);
  return map;
}
