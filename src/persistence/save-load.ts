import type {
  AI,
  EntityId,
  Equipment,
  Equippable,
  Fighter,
  Inventory,
  ItemComponent,
  Position,
  Renderable,
} from '@/components';
import type { Message } from '@/ui/message-log';
import type { GameState } from '@/types';
import type { TileType } from '@/types';
import type { SessionSettings } from '@/persistence/settings';

export const SAVE_VERSION = 2;

export interface SavedWorldData {
  nextId: number;
  positions: Array<[EntityId, Position]>;
  renderables: Array<[EntityId, Renderable]>;
  fighters: Array<[EntityId, Fighter]>;
  ais: Array<[EntityId, AI]>;
  items: Array<[EntityId, ItemComponent]>;
  equippables: Array<[EntityId, Equippable]>;
  inventories: Array<[EntityId, Inventory]>;
  equipments: Array<[EntityId, Equipment]>;
  players: EntityId[];
  blockers: EntityId[];
  dead: EntityId[];
}

export interface SavedMapTile {
  type: TileType;
  explored: boolean;
}

export interface SavedMapRoom {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SavedMapData {
  width: number;
  height: number;
  tiles: SavedMapTile[][];
  rooms: SavedMapRoom[];
}

export interface SavedLogData {
  messages: Message[];
  turn: number;
  maxMessages: number;
}

export interface SavedEngineData {
  dungeonLevel: number;
  playerId: EntityId;
  killCount: number;
  elapsedTime: number;
  turnNumber: number;
  state: Extract<GameState, 'playing'>;
}

export interface SaveBlob {
  version: number;
  savedAt: string;
  engine: SavedEngineData;
  world: SavedWorldData;
  map: SavedMapData;
  log: SavedLogData;
  session?: SessionSettings;
}

type JsonObject = Record<string, unknown>;

export function asObject(value: unknown, label: string): JsonObject {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${label} must be an object.`);
  }

  return value as JsonObject;
}

export function asArray(value: unknown, label: string): unknown[] {
  if (!Array.isArray(value)) {
    throw new Error(`${label} must be an array.`);
  }

  return value;
}

export function asNumber(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${label} must be a finite number.`);
  }

  return value;
}

export function asString(value: unknown, label: string): string {
  if (typeof value !== 'string') {
    throw new Error(`${label} must be a string.`);
  }

  return value;
}

export function asBoolean(value: unknown, label: string): boolean {
  if (typeof value !== 'boolean') {
    throw new Error(`${label} must be a boolean.`);
  }

  return value;
}

export function parseSaveBlob(raw: string): SaveBlob {
  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('Save data is not valid JSON.');
  }

  const root = asObject(parsed, 'Save blob');
  const version = asNumber(root.version, 'Save blob version');
  if (version !== 1 && version !== 2) {
    throw new Error(`Unsupported save version: ${version}.`);
  }

  asString(root.savedAt, 'Save timestamp');
  asObject(root.engine, 'Save engine payload');
  asObject(root.world, 'Save world payload');
  asObject(root.map, 'Save map payload');
  asObject(root.log, 'Save log payload');

  // v1 blobs have no session field — that's fine, the field is optional
  const blob = root as unknown as SaveBlob;
  blob.version = SAVE_VERSION;
  return blob;
}