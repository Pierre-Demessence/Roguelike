import type { AI, EntityId, Equipment, Equippable, Fighter, GoldDrop, Inventory, ItemInfo, Position, Renderable, UsableItem } from '@/components';
import type { SaveMode } from '@/persistence/save-mode';
import type { SessionSettings } from '@/persistence/settings';
import type { GameState, TileType } from '@/types';
import type { TileMaterialId } from '@/types/tile';
import type { Message } from '@/ui/message-log';

import { asNumber, asObject, asString } from '@pierre/ecs/validation';

import { migrations } from '@/persistence/migrations';

/** Current save format version (integer). 0 = dev, bump to 1+ for production. */
export const SAVE_VERSION = 0;

export interface SavedWorldData {
  activeTurn: EntityId[];
  ais: Array<[EntityId, AI]>;
  blockers: EntityId[];
  cameraTarget: EntityId[];
  dead: EntityId[];
  equipments: Array<[EntityId, Equipment]>;
  equippables: Array<[EntityId, Equippable]>;
  fighters: Array<[EntityId, Fighter]>;
  goldDrops: Array<[EntityId, GoldDrop]>;
  inventories: Array<[EntityId, Inventory]>;
  itemEffects: Array<[EntityId, UsableItem]>;
  itemInfos: Array<[EntityId, ItemInfo]>;
  nextId: number;
  playerControlled: EntityId[];
  players: EntityId[];
  position: Array<[EntityId, Position]>;
  renderables: Array<[EntityId, Renderable]>;
}

export interface SavedMapTile {
  explored: boolean;
  materialId?: TileMaterialId;
  type: TileType;
  visualSeed?: number;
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
  gameSeconds: number;
  killCount: number;
  playerId: EntityId;
  state: Extract<GameState, 'playing'>;
  turnNumber: number;
}

export interface SaveBlob {
  characterId?: string;
  engine: SavedEngineData;
  log: SavedLogData;
  map: SavedMapData;
  mode?: SaveMode;
  savedAt: string;
  session?: SessionSettings;
  version: number;
  world: SavedWorldData;
}
export { asArray, asBoolean, asNumber, asObject, asString } from '@pierre/ecs/validation';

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

  asString(root.savedAt, 'Save timestamp');
  asObject(root.engine, 'Save engine payload');
  asObject(root.world, 'Save world payload');
  asObject(root.map, 'Save map payload');
  asObject(root.log, 'Save log payload');

  // Legacy saves (pre-character system) may not have characterId
  if (root.characterId !== undefined) {
    asString(root.characterId, 'Save character ID');
  }

  const migrated = migrations.run(root, version, SAVE_VERSION);
  return migrated as unknown as SaveBlob;
}
