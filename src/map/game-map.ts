import type { Position } from '@/components';
import type { SavedMapData } from '@/persistence/save-load';
import type { Tile, TileMaterialId } from '@/types/tile';

import {
  asArray,
  asBoolean,
  asNumber,
  asObject,
  asString,

} from '@/persistence/save-load';
import { defaultMaterialForTileType, TileType } from '@/types';

/** A room rectangle in map coordinates — x2/y2 are exclusive upper bounds. */
export interface Rect {
  x1: number;
  x2: number;
  y1: number;
  y2: number;
}

function createRect(x: number, y: number, w: number, h: number): Rect {
  return { x1: x, x2: x + w, y1: y, y2: y + h };
}

function rectCenter(rect: Rect): Position {
  return {
    x: Math.floor((rect.x1 + rect.x2) / 2),
    y: Math.floor((rect.y1 + rect.y2) / 2),
  };
}

function rectsIntersect(a: Rect, b: Rect): boolean {
  return a.x1 <= b.x2 && a.x2 >= b.x1 && a.y1 <= b.y2 && a.y2 >= b.y1;
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomVisualSeed(): number {
  return Math.floor(Math.random() * 0x100000000);
}

function coordinateVisualSeed(x: number, y: number, type: TileType): number {
  let hash = 2166136261;
  hash ^= x;
  hash = Math.imul(hash, 16777619);
  hash ^= y;
  hash = Math.imul(hash, 16777619);
  hash ^= type;
  hash = Math.imul(hash, 16777619);
  return hash >>> 0;
}

function createTile(type: TileType, explored: boolean, options: SetTileOptions = {}): Tile {
  const isWall = type === TileType.Wall;
  return {
    blocked: isWall,
    blocksSight: isWall,
    explored,
    materialId: options.materialId ?? defaultMaterialForTileType(type),
    type,
    visible: false,
    visualSeed: options.visualSeed ?? randomVisualSeed(),
  };
}

interface SetTileOptions {
  materialId?: TileMaterialId;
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
        this.tiles[y][x] = createTile(TileType.Wall, false);
      }
    }
  }

  blocksSight(x: number, y: number): boolean {
    if (!this.isInBounds(x, y))
      return true;
    return this.tiles[y][x].blocksSight;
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
        const type = parseTileType(asNumber(parsedTile.type, `${tileLabel}.type`), `${tileLabel}.type`);
        const materialId = parseTileMaterialId(parsedTile.materialId, defaultMaterialForTileType(type), `${tileLabel}.materialId`);
        const visualSeed = parseTileVisualSeed(parsedTile.visualSeed, coordinateVisualSeed(x, y, type), `${tileLabel}.visualSeed`);
        map.setTile(x, y, type, { materialId, visualSeed });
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
    return this.tiles[y][x].blocked;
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

  setTile(x: number, y: number, type: TileType, options: SetTileOptions = {}): void {
    if (!this.isInBounds(x, y))
      return;
    const previous = this.tiles[y][x];
    const preserveVisuals = previous.type === type;
    this.tiles[y][x] = createTile(type, previous.explored, {
      materialId: options.materialId ?? (preserveVisuals ? previous.materialId : undefined),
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
        materialId: tile.materialId,
        type: tile.type,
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

function parseTileType(value: number, label: string): TileType {
  if (Object.values(TileType).includes(value as TileType)) {
    return value as TileType;
  }

  throw new Error(`${label} is not a supported tile type.`);
}

function parseTileMaterialId(value: unknown, fallback: TileMaterialId, label: string): TileMaterialId {
  if (value === undefined)
    return fallback;
  return asString(value, label);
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

function carveRoom(map: GameMap, room: Rect): void {
  for (let y = room.y1 + 1; y < room.y2; y++) {
    for (let x = room.x1 + 1; x < room.x2; x++) {
      map.setTile(x, y, TileType.Floor);
    }
  }
}

function carveHorizontalTunnel(map: GameMap, x1: number, x2: number, y: number): void {
  for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++) {
    map.setTile(x, y, TileType.Floor);
  }
}

function carveVerticalTunnel(map: GameMap, y1: number, y2: number, x: number): void {
  for (let y = Math.min(y1, y2); y <= Math.max(y1, y2); y++) {
    map.setTile(x, y, TileType.Floor);
  }
}

/** Procedurally generate a dungeon with connected rooms; retries room placement up to maxRooms × 10 attempts. */
export function generateDungeon(
  width: number,
  height: number,
  maxRooms: number,
  roomMinSize: number,
  roomMaxSize: number,
): GameMap {
  const map = new GameMap(width, height);

  // Retry with increasing attempts to guarantee at least one room
  for (let i = 0; i < maxRooms * 10; i++) {
    if (map.rooms.length >= maxRooms)
      break;
    const w = randomInt(roomMinSize, roomMaxSize);
    const h = randomInt(roomMinSize, roomMaxSize);
    const x = randomInt(1, width - w - 1);
    const y = randomInt(1, height - h - 1);
    const newRoom = createRect(x, y, w, h);

    if (map.rooms.some(other => rectsIntersect(newRoom, other))) {
      continue;
    }

    carveRoom(map, newRoom);

    if (map.rooms.length > 0) {
      const prevCenter = rectCenter(map.rooms.at(-1)!);
      const newCenter = rectCenter(newRoom);
      if (Math.random() < 0.5) {
        carveHorizontalTunnel(map, prevCenter.x, newCenter.x, prevCenter.y);
        carveVerticalTunnel(map, prevCenter.y, newCenter.y, newCenter.x);
      }
      else {
        carveVerticalTunnel(map, prevCenter.y, newCenter.y, prevCenter.x);
        carveHorizontalTunnel(map, prevCenter.x, newCenter.x, newCenter.y);
      }
    }

    map.rooms.push(newRoom);
  }

  if (map.rooms.length === 0) {
    const fallback = createRect(Math.floor(width / 2) - 4, Math.floor(height / 2) - 4, 8, 8);
    carveRoom(map, fallback);
    map.rooms.push(fallback);
  }

  const lastRoom = map.rooms.at(-1)!;
  const stairsPos = rectCenter(lastRoom);
  map.setTile(stairsPos.x, stairsPos.y, TileType.StairsDown);

  return map;
}
