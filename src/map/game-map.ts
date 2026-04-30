import type { Theme } from './generation/theme';
import type { SavedMapData } from '@/persistence/save-load';
import type { Tile, TileId } from '@/types/tile';

import {
  asArray,
  asBoolean,
  asNumber,
  asObject,
  asString,

} from '@/persistence/save-load';
import { getTileDef } from '@/types';

import { runTheme } from './generation/run-theme';
import { evaluateScalable } from './generation/scalable';
import { DEFAULT_THEME_HEIGHT, DEFAULT_THEME_WIDTH } from './generation/theme';

import '@/map/generation/generators/index';
import '@/content/themes/index';

/** A room rectangle in map coordinates — x2/y2 are exclusive upper bounds. */
export interface Rect {
  x1: number;
  x2: number;
  y1: number;
  y2: number;
}

function randomVisualSeed(): number {
  return Math.floor(Math.random() * 0x100000000);
}

function hashString(str: string): number {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function coordinateVisualSeed(x: number, y: number, tileId: TileId): number {
  let hash = 2166136261;
  hash ^= x;
  hash = Math.imul(hash, 16777619);
  hash ^= y;
  hash = Math.imul(hash, 16777619);
  hash ^= hashString(tileId);
  hash = Math.imul(hash, 16777619);
  return hash >>> 0;
}

function createTile(tileId: TileId, explored: boolean, options: SetTileOptions = {}): Tile {
  return {
    explored,
    tileId,
    visible: false,
    visualSeed: options.visualSeed ?? randomVisualSeed(),
  };
}

interface SetTileOptions {
  visualSeed?: number;
}

export class GameMap {
  height: number;
  rooms: Rect[] = [];
  tiles: Tile[][];
  width: number;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.tiles = [];
    for (let y = 0; y < height; y++) {
      this.tiles[y] = [];
      for (let x = 0; x < width; x++) {
        this.tiles[y][x] = createTile('basalt_wall' as TileId, false);
      }
    }
  }

  blocksSight(x: number, y: number): boolean {
    if (!this.isInBounds(x, y))
      return true;
    return getTileDef(this.tiles[y][x].tileId).blocksSight;
  }

  static fromJSON(data: SavedMapData): GameMap {
    const source = asObject(data, 'Map save payload');
    const width = asNumber(source.width, 'Map.width');
    const height = asNumber(source.height, 'Map.height');
    const map = new GameMap(width, height);
    const tiles = asArray(source.tiles, 'Map.tiles');

    if (tiles.length !== height) {
      throw new Error('Map.tiles height does not match Map.height.');
    }

    tiles.forEach((row, y) => {
      const parsedRow = asArray(row, `Map.tiles[${y}]`);
      if (parsedRow.length !== width) {
        throw new Error(`Map.tiles[${y}] width does not match Map.width.`);
      }

      parsedRow.forEach((tile, x) => {
        const parsedTile = asObject(tile, `Map.tiles[${y}][${x}]`);
        const tileLabel = `Map.tiles[${y}][${x}]`;
        const tileId = asString(parsedTile.tileId, `${tileLabel}.tileId`) as TileId;
        getTileDef(tileId); // validates tileId is registered
        const visualSeed = parseTileVisualSeed(parsedTile.visualSeed, coordinateVisualSeed(x, y, tileId), `${tileLabel}.visualSeed`);
        map.setTile(x, y, tileId, { visualSeed });
        map.tiles[y][x].explored = asBoolean(parsedTile.explored, `Map.tiles[${y}][${x}].explored`);
        map.tiles[y][x].visible = false;
      });
    });

    map.rooms = asArray(source.rooms, 'Map.rooms').map((room, index) => parseRoom(room, `Map.rooms[${index}]`));
    return map;
  }

  isBlocked(x: number, y: number): boolean {
    if (!this.isInBounds(x, y))
      return true;
    return !getTileDef(this.tiles[y][x].tileId).passable;
  }

  isInBounds(x: number, y: number): boolean {
    return x >= 0 && x < this.width && y >= 0 && y < this.height;
  }

  /** Clear the visible flag on all tiles (explored state is preserved). */
  resetVisibility(): void {
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        this.tiles[y][x].visible = false;
      }
    }
  }

  setTile(x: number, y: number, tileId: TileId, options: SetTileOptions = {}): void {
    if (!this.isInBounds(x, y))
      return;
    const previous = this.tiles[y][x];
    const preserveVisuals = previous.tileId === tileId;
    this.tiles[y][x] = createTile(tileId, previous.explored, {
      visualSeed: options.visualSeed ?? (preserveVisuals ? previous.visualSeed : undefined),
    });
  }

  toJSON(): SavedMapData {
    return {
      height: this.height,
      width: this.width,
      rooms: this.rooms.map(room => ({
        h: room.y2 - room.y1,
        w: room.x2 - room.x1,
        x: room.x1,
        y: room.y1,
      })),
      tiles: this.tiles.map(row => row.map(tile => ({
        explored: tile.explored,
        tileId: tile.tileId,
        visualSeed: tile.visualSeed,
      }))),
    };
  }
}

function parseRoom(value: unknown, label: string): Rect {
  const room = asObject(value, label);
  const x = asNumber(room.x, `${label}.x`);
  const y = asNumber(room.y, `${label}.y`);
  const w = asNumber(room.w, `${label}.w`);
  const h = asNumber(room.h, `${label}.h`);
  if (w <= 0 || h <= 0) {
    throw new Error(`${label} must have positive width and height.`);
  }

  return {
    x1: x,
    x2: x + w,
    y1: y,
    y2: y + h,
  };
}

function parseTileVisualSeed(value: unknown, fallback: number, label: string): number {
  if (value === undefined)
    return fallback;
  const visualSeed = asNumber(value, label);
  if (!Number.isInteger(visualSeed) || visualSeed < 0 || visualSeed > 0xFFFFFFFF) {
    throw new Error(`${label} must be an integer between 0 and 4294967295.`);
  }
  return visualSeed;
}

export interface GeneratedDungeon {
  map: GameMap;
  spawn: { x: number; y: number };
  stairs: { x: number; y: number };
}

/** Procedurally generate a dungeon via the theme pipeline; retries on failure. */
export function generateDungeon(theme: Theme, dungeonLevel: number): GeneratedDungeon {
  const baseSeed = Math.floor(Math.random() * 0x100000000);

  const width = Math.max(
    1,
    Math.floor(evaluateScalable(theme.mapSize?.width ?? DEFAULT_THEME_WIDTH, dungeonLevel)),
  );
  const height = Math.max(
    1,
    Math.floor(evaluateScalable(theme.mapSize?.height ?? DEFAULT_THEME_HEIGHT, dungeonLevel)),
  );

  const result = runTheme({
    depth: dungeonLevel,
    height,
    seed: baseSeed,
    themeId: theme.id,
    width,
  });

  if ('error' in result) {
    throw new Error(`Dungeon generation failed: ${result.error}`);
  }

  // Themes that crop their grid (e.g. via `trim_to_floor`) return tiles
  // with smaller-than-requested dimensions; the GameMap follows the
  // actual grid size, not the requested noise-grid size.
  const actualHeight = result.tiles.length;
  const actualWidth = result.tiles[0]?.length ?? 0;

  const map = new GameMap(actualWidth, actualHeight);
  for (let y = 0; y < actualHeight; y++) {
    for (let x = 0; x < actualWidth; x++) {
      map.tiles[y][x] = createTile(result.tiles[y][x], false, {});
    }
  }

  map.rooms = extractRooms(result.tiles, actualWidth, actualHeight);

  return { map, spawn: result.spawn, stairs: result.stairs };
}

/**
 * Flood-fill floor tiles into rectangular rooms. Simple heuristic for the
 *  room-corridor dungeon shape: each connected component of passable tiles
 *  becomes one room bounding box.
 */
function extractRooms(tiles: TileId[][], width: number, height: number): Rect[] {
  const visited = new Uint8Array(width * height);
  const rooms: Rect[] = [];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (visited[y * width + x])
        continue;
      if (!getTileDef(tiles[y][x]).passable)
        continue;

      // Flood fill to find connected component
      const queue: { x: number; y: number }[] = [{ x, y }];
      visited[y * width + x] = 1;
      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;

      while (queue.length > 0) {
        const p = queue.shift()!;
        if (p.x < minX)
          minX = p.x;
        if (p.x > maxX)
          maxX = p.x;
        if (p.y < minY)
          minY = p.y;
        if (p.y > maxY)
          maxY = p.y;

        for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
          const nx = p.x + dx;
          const ny = p.y + dy;
          if (nx < 0 || nx >= width || ny < 0 || ny >= height)
            continue;
          if (visited[ny * width + nx])
            continue;
          if (!getTileDef(tiles[ny][nx]).passable)
            continue;
          visited[ny * width + nx] = 1;
          queue.push({ x: nx, y: ny });
        }
      }

      rooms.push({ x1: minX, x2: maxX + 1, y1: minY, y2: maxY + 1 });
    }
  }

  return rooms;
}
