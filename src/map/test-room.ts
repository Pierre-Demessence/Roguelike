import type { Rect } from './game-map';

import { TileType } from '@/types';

import { GameMap } from './game-map';

export function generateTestRoom(width: number, height: number): GameMap {
  const map = new GameMap(width, height);

  // Fill interior with floor, leaving a 1-tile wall border.
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      map.setTile(x, y, TileType.Floor);
    }
  }

  // Autotile test shapes — wall blocks placed on the interior floor.
  addAutotileTestShapes(map);

  const room: Rect = { x1: 0, x2: width, y1: 0, y2: height };
  map.rooms.push(room);
  return map;
}

function addAutotileTestShapes(map: GameMap): void {
  // Only place shapes when the room is large enough (real test room is 80×80).
  if (map.width < 40 || map.height < 40)
    return;

  // 3x3 wall block at (5, 5) — produces interior, edges, and corners
  for (let y = 5; y <= 7; y++) {
    for (let x = 5; x <= 7; x++) {
      map.setTile(x, y, TileType.Wall);
    }
  }

  // Lone wall at (10, 5) — isolated tile, mask 0
  map.setTile(10, 5, TileType.Wall);

  // 2x3 wall block at (5, 10) — narrow corridor width block
  for (let y = 10; y <= 12; y++) {
    for (let x = 5; x <= 6; x++) {
      map.setTile(x, y, TileType.Wall);
    }
  }

  // T-junction: horizontal bar (3 tiles) with a south stem
  const tjY = 15;
  const tjX = 6;
  for (let x = 5; x <= 7; x++) map.setTile(x, tjY, TileType.Wall); // top bar
  map.setTile(tjX, tjY + 1, TileType.Wall); // stem down

  // Diagonal-like step: L-shaped 3-tile corner
  map.setTile(12, 5, TileType.Wall); // top
  map.setTile(12, 6, TileType.Wall); // below top (vertical segment)
  map.setTile(13, 6, TileType.Wall); // right of vertical (horizontal segment)
}
