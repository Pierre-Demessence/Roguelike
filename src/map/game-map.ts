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

import { ConnectorsGenerator, PlaceStairsGenerator, RoomsCorridorsGenerator } from './generation/generators/index';
import { runPipeline } from './generation/orchestrator';
import { stoneDungeonV0 } from './generation/themes/index';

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

/** Procedurally generate a dungeon via the role-based pipeline; retries on failure up to 8 attempts. */
export function generateDungeon(
  width: number,
  height: number,
  maxRooms: number,
  roomMinSize: number,
  roomMaxSize: number,
): GameMap {
  const baseSeed = Math.floor(Math.random() * 0x100000000);

  for (let attempt = 0; attempt < 8; attempt++) {
    const seed = (baseSeed + attempt) >>> 0;
    const roomsGen = new RoomsCorridorsGenerator({ maxRooms, roomMaxSize, roomMinSize });

    const result = runPipeline({
      height,
      seed,
      theme: stoneDungeonV0,
      width,
      steps: [
        roomsGen,
        new PlaceStairsGenerator(),
        new ConnectorsGenerator(),
      ],
    });

    if ('tiles' in result) {
      const map = new GameMap(width, height);
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          map.tiles[y][x] = createTile(result.tiles[y][x], false, {});
        }
      }
      map.rooms = roomsGen.rooms.map(r => ({
        x1: r.x1,
        x2: r.x2,
        y1: r.y1,
        y2: r.y2,
      }));
      return map;
    }
  }

  throw new Error('Failed to generate a valid dungeon after 8 attempts.');
}
