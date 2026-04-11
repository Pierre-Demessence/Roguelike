import type { SaveBlob } from './save-load';
import type { Game } from '@/game/game';

import { parseSaveBlob, SAVE_VERSION } from './save-load';

export const SAVE_SLOT_COUNT = 5;
/** Slot index reserved for automatic saves — cannot be manually overwritten. */
export const AUTO_SAVE_SLOT = 0;
export const MANUAL_SAVE_SLOTS = [1, 2, 3, 4] as const;
export const AUTO_SAVE_LABEL = 'Auto-save';

const SAVE_META_KEY = 'roguelike_save_meta';
const SAVE_KEY_PREFIX = 'roguelike_save_';

/** Lightweight slot summary displayed in save/load UI — extracted from the full SaveBlob on write. */
export interface SaveSlotMetadata {
  name: string;
  dungeonLevel: number;
  elapsedTime: number;
  index: number;
  isAutoSave: boolean;
  killCount: number;
  playerHp: number;
  playerMaxHp: number;
  savedAt: string;
  version: number;
}

export interface SaveSlotSummary {
  canManualSave: boolean;
  index: number;
  isAutoSave: boolean;
  metadata: SaveSlotMetadata | null;
}

interface SaveMetadataStore {
  slots: Array<SaveSlotMetadata | null>;
}

type SaveEngine = Pick<Game, 'getSerializableState' | 'loadFromState'>;

export function listSlots(): SaveSlotSummary[] {
  const store = loadMetadataStore();

  return Array.from({ length: SAVE_SLOT_COUNT }, (_, index) => ({
    canManualSave: index !== AUTO_SAVE_SLOT,
    index,
    isAutoSave: index === AUTO_SAVE_SLOT,
    metadata: store.slots[index] ?? null,
  }));
}

export function getMostRecentSlot(): SaveSlotSummary | null {
  const occupied = listSlots()
    .filter(slot => slot.metadata)
    .sort((left, right) => {
      const leftTime = Date.parse(left.metadata?.savedAt ?? '');
      const rightTime = Date.parse(right.metadata?.savedAt ?? '');
      return rightTime - leftTime;
    });

  return occupied[0] ?? null;
}

export function saveToSlot(index: number, engine: SaveEngine): SaveSlotMetadata {
  assertValidSlot(index);
  const existing = loadMetadataStore().slots[index];
  const savedAt = new Date().toISOString();
  const blob: SaveBlob = {
    ...engine.getSerializableState(),
    savedAt,
  };
  const metadata = createMetadata(index, blob, existing);

  try {
    localStorage.setItem(getSlotDataKey(index), JSON.stringify(blob));
    writeMetadata(index, metadata);
  }
  catch (error) {
    throw toStorageError(error);
  }

  return metadata;
}

export function loadFromSlot(index: number, engine: SaveEngine): SaveBlob {
  assertValidSlot(index);
  const raw = localStorage.getItem(getSlotDataKey(index));
  if (!raw) {
    throw new Error('This save slot is empty.');
  }

  const blob = parseSaveBlob(raw);
  engine.loadFromState(blob);
  return blob;
}

export function deleteSlot(index: number): void {
  assertValidSlot(index);

  try {
    localStorage.removeItem(getSlotDataKey(index));
    writeMetadata(index, null);
  }
  catch (error) {
    throw toStorageError(error);
  }
}

function createMetadata(
  index: number,
  blob: SaveBlob,
  existing: SaveSlotMetadata | null,
): SaveSlotMetadata {
  const playerEntry = blob.world.fighters.find(([entityId]) => entityId === blob.engine.playerId);
  const playerFighter = playerEntry?.[1];

  if (!playerFighter) {
    throw new Error('Save data is missing the player fighter component.');
  }

  return {
    name: index === AUTO_SAVE_SLOT ? AUTO_SAVE_LABEL : existing?.name ?? `Save Slot ${index}`,
    dungeonLevel: blob.engine.dungeonLevel,
    elapsedTime: blob.engine.elapsedTime,
    index,
    isAutoSave: index === AUTO_SAVE_SLOT,
    killCount: blob.engine.killCount,
    playerHp: playerFighter.hp,
    playerMaxHp: playerFighter.maxHp,
    savedAt: blob.savedAt,
    version: SAVE_VERSION,
  };
}

function loadMetadataStore(): SaveMetadataStore {
  try {
    const raw = localStorage.getItem(SAVE_META_KEY);
    if (!raw) {
      return { slots: createEmptySlots() };
    }

    const parsed = JSON.parse(raw) as Partial<SaveMetadataStore>;
    if (!parsed || !Array.isArray(parsed.slots)) {
      return { slots: createEmptySlots() };
    }

    const slots = createEmptySlots();
    for (let index = 0; index < SAVE_SLOT_COUNT; index++) {
      const slot = parsed.slots[index];
      slots[index] = isSaveSlotMetadata(slot, index) ? slot : null;
    }

    return { slots };
  }
  catch {
    return { slots: createEmptySlots() };
  }
}

function writeMetadata(index: number, metadata: SaveSlotMetadata | null): void {
  const store = loadMetadataStore();
  store.slots[index] = metadata;
  localStorage.setItem(SAVE_META_KEY, JSON.stringify(store));
}

function isSaveSlotMetadata(value: unknown, index: number): value is SaveSlotMetadata {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }

  const candidate = value as Partial<SaveSlotMetadata>;
  const dungeonLevel = candidate.dungeonLevel;
  const killCount = candidate.killCount;
  const playerHp = candidate.playerHp;
  const playerMaxHp = candidate.playerMaxHp;
  const elapsedTime = candidate.elapsedTime;
  const hasValidDungeonLevel = typeof dungeonLevel === 'number' && Number.isFinite(dungeonLevel) && dungeonLevel >= 1;
  const hasValidKillCount = typeof killCount === 'number' && Number.isFinite(killCount) && killCount >= 0;
  const hasValidPlayerHp = typeof playerHp === 'number' && Number.isFinite(playerHp) && playerHp >= 0;
  const hasValidPlayerMaxHp = typeof playerMaxHp === 'number' && Number.isFinite(playerMaxHp) && playerMaxHp >= 0;
  const hasValidElapsedTime = typeof elapsedTime === 'number' && Number.isFinite(elapsedTime) && elapsedTime >= 0;
  return candidate.index === index
    && typeof candidate.name === 'string'
    && typeof candidate.isAutoSave === 'boolean'
    && hasValidDungeonLevel
    && hasValidKillCount
    && hasValidPlayerHp
    && hasValidPlayerMaxHp
    && playerMaxHp >= playerHp
    && hasValidElapsedTime
    && typeof candidate.savedAt === 'string'
    && Number.isFinite(Date.parse(candidate.savedAt))
    && typeof candidate.version === 'number';
}

function createEmptySlots(): Array<SaveSlotMetadata | null> {
  return Array.from<SaveSlotMetadata | null>({ length: SAVE_SLOT_COUNT }).fill(null);
}

function getSlotDataKey(index: number): string {
  return `${SAVE_KEY_PREFIX}${index}`;
}

function assertValidSlot(index: number): void {
  if (!Number.isInteger(index) || index < 0 || index >= SAVE_SLOT_COUNT) {
    throw new Error(`Invalid save slot: ${index}.`);
  }
}

function toStorageError(error: unknown): Error {
  if (error instanceof DOMException) {
    if (error.name === 'QuotaExceededError') {
      return new Error('Save failed because local storage is full.');
    }

    if (error.name === 'SecurityError') {
      return new Error('Save failed because browser storage access is blocked.');
    }

    if (error.name === 'NotAllowedError') {
      return new Error('Save failed because browser storage access was denied.');
    }
  }

  return error instanceof Error ? error : new Error('Save storage failed.');
}
