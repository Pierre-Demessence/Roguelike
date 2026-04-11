import type { AI, EntityId, Equipment, Equippable, Fighter, Inventory, ItemComponent, Position, Renderable } from '@/components';
import type { SessionSettings } from '@/persistence/settings';
import type { GameState, TileType } from '@/types';
import type { Message } from '@/ui/message-log';

import { asNumber, asObject, asString } from '@/ecs/validation';

/** Current save format version — older saves are migrated on load if version differs. */
export const SAVE_VERSION = 2;

export interface SavedWorldData {
  ais: Array<[EntityId, AI]>;
  blockers: EntityId[];
  dead: EntityId[];
  equipments: Array<[EntityId, Equipment]>;
  equippables: Array<[EntityId, Equippable]>;
  fighters: Array<[EntityId, Fighter]>;
  inventories: Array<[EntityId, Inventory]>;
  items: Array<[EntityId, ItemComponent]>;
  nextId: number;
  players: EntityId[];
  positions: Array<[EntityId, Position]>;
  renderables: Array<[EntityId, Renderable]>;
}

export interface SavedMapTile {
  explored: boolean;
  type: TileType;
}

export interface SavedMapRoom {
  h: number;
  w: number;
  x: number;
  y: number;
}

export interface SavedMapData {
  height: number;
  rooms: SavedMapRoom[];
  tiles: SavedMapTile[][];
  width: number;
}

export interface SavedLogData {
  maxMessages: number;
  messages: Message[];
  turn: number;
}

export interface SavedEngineData {
  dungeonLevel: number;
  elapsedTime: number;
  killCount: number;
  playerId: EntityId;
  state: Extract<GameState, 'playing'>;
  turnNumber: number;
}

export interface SaveBlob {
  engine: SavedEngineData;
  log: SavedLogData;
  map: SavedMapData;
  savedAt: string;
  session?: SessionSettings;
  version: number;
  world: SavedWorldData;
}
export { asArray, asBoolean, asNumber, asObject, asString } from '@/ecs/validation';

/** Parse and validate a JSON save string, upgrading older save versions to current. */
export function parseSaveBlob(raw: string): SaveBlob {
  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  }
  catch {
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
