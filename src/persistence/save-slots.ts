import type { SaveBlob } from './save-load';
import type { SaveMode } from './save-mode';
import type { Game } from '@/game/game';

import { getGameClass, getRace } from '@/content/registry';

import { AUTO_SAVE_SLOT, getCharacter, getMetaKey, getSlotKey, listCharacters, SLOTS_PER_CHARACTER } from './character-registry';
import { storage } from './local-storage-backend';
import { parseSaveBlob, SAVE_VERSION } from './save-load';
import { canManualSave } from './save-mode';

export { AUTO_SAVE_SLOT } from './character-registry';
export const MANUAL_SAVE_SLOT = 1;
export const AUTO_SAVE_LABEL = 'Auto-save';

/** Lightweight slot summary displayed in save/load UI — extracted from the full SaveBlob on write. */
export interface SaveSlotMetadata {
  name: string;
  characterId: string;
  characterName: string;
  className?: string;
  dungeonLevel: number;
  elapsedTime: number;
  index: number;
  isAutoSave: boolean;
  killCount: number;
  level: number;
  mode: SaveMode;
  playerGlyph: string;
  playerHp: number;
  playerMaterialId?: string;
  playerMaxHp: number;
  playerSpriteKey?: string;
  raceName: string;
  savedAt: string;
  version: number;
}

export interface SaveSlotSummary {
  canManualSave: boolean;
  characterId: string;
  index: number;
  isAutoSave: boolean;
  metadata: SaveSlotMetadata | null;
}

interface SaveMetadataStore {
  slots: Array<SaveSlotMetadata | null>;
}

type SaveEngine = Pick<Game, 'getSerializableState' | 'loadFromState'>;

export function listSlots(characterId: string): SaveSlotSummary[] {
  const store = loadMetadataStore(characterId);
  const character = getCharacter(characterId);
  const mode = character?.mode ?? 'adventure';
  const allowManual = canManualSave(mode);

  return Array.from({ length: SLOTS_PER_CHARACTER }, (_, index) => ({
    canManualSave: index !== AUTO_SAVE_SLOT && allowManual,
    characterId,
    index,
    isAutoSave: index === AUTO_SAVE_SLOT,
    metadata: store.slots[index] ?? null,
  })).filter(slot => slot.isAutoSave || allowManual);
}

export function listAllSaves(): SaveSlotSummary[] {
  const characters = listCharacters();
  const all: SaveSlotSummary[] = [];

  for (const char of characters) {
    const slots = listSlots(char.id);
    for (const slot of slots) {
      if (slot.metadata) {
        all.push(slot);
      }
    }
  }

  all.sort((a, b) => {
    const aTime = Date.parse(a.metadata?.savedAt ?? '');
    const bTime = Date.parse(b.metadata?.savedAt ?? '');
    return bTime - aTime;
  });

  return all;
}

export function getMostRecentSlot(): SaveSlotSummary | null {
  const all = listAllSaves();
  return all[0] ?? null;
}

export async function saveToSlot(characterId: string, index: number, engine: SaveEngine): Promise<SaveSlotMetadata> {
  assertValidSlot(index);

  const character = getCharacter(characterId);
  const mode = character?.mode ?? 'adventure';
  if (index !== AUTO_SAVE_SLOT && !canManualSave(mode)) {
    throw new Error('Manual saves are not available in permadeath mode.');
  }

  const existing = loadMetadataStore(characterId).slots[index];
  const blob: SaveBlob = {
    ...engine.getSerializableState(),
    characterId,
    mode,
    savedAt: new Date().toISOString(),
  };

  const characterName = listCharacters().find(c => c.id === characterId)?.name ?? 'Unknown';
  const metadata = createMetadata(characterId, characterName, index, blob, existing);

  try {
    await storage.save(getSlotKey(characterId, index), JSON.stringify(blob));
    writeMetadata(characterId, index, metadata);
  }
  catch (error) {
    throw toStorageError(error);
  }

  return metadata;
}

export async function loadFromSlot(characterId: string, index: number, engine: SaveEngine): Promise<SaveBlob> {
  assertValidSlot(index);
  const raw = await storage.load(getSlotKey(characterId, index));
  if (!raw) {
    throw new Error('This save slot is empty or corrupted.');
  }

  const blob = parseSaveBlob(raw);
  engine.loadFromState(blob);
  return blob;
}

export async function deleteSlot(characterId: string, index: number): Promise<void> {
  assertValidSlot(index);

  try {
    await storage.delete(getSlotKey(characterId, index));
    writeMetadata(characterId, index, null);
  }
  catch (error) {
    throw toStorageError(error);
  }
}

function createMetadata(
  characterId: string,
  characterName: string,
  index: number,
  blob: SaveBlob,
  existing: SaveSlotMetadata | null,
): SaveSlotMetadata {
  const playerEntry = blob.world.fighters.find(([entityId]) => entityId === blob.engine.playerId);
  const playerFighter = playerEntry?.[1];
  const playerRenderable = blob.world.renderables.find(([entityId]) => entityId === blob.engine.playerId)?.[1];

  if (!playerFighter) {
    throw new Error('Save data is missing the player fighter component.');
  }

  let raceName = playerFighter.raceId;
  let className: string | undefined;
  try {
    raceName = getRace(playerFighter.raceId).name;
  }
  catch { /* keep raw ID */ }
  if (playerFighter.classId) {
    className = playerFighter.classId;
    try {
      className = getGameClass(playerFighter.classId).name;
    }
    catch { /* keep raw ID */ }
  }

  return {
    name: index === AUTO_SAVE_SLOT ? AUTO_SAVE_LABEL : existing?.name ?? 'Manual Save',
    characterId,
    characterName,
    className,
    dungeonLevel: blob.engine.dungeonLevel,
    elapsedTime: blob.engine.elapsedTime,
    index,
    isAutoSave: index === AUTO_SAVE_SLOT,
    killCount: blob.engine.killCount,
    level: playerFighter.level ?? 1,
    mode: blob.mode ?? 'adventure',
    playerGlyph: playerRenderable?.glyph ?? '@',
    playerHp: playerFighter.hp,
    playerMaterialId: playerRenderable?.materialId,
    playerMaxHp: playerFighter.maxHp,
    playerSpriteKey: playerRenderable?.spriteKey,
    raceName,
    savedAt: blob.savedAt,
    version: SAVE_VERSION,
  };
}

function loadMetadataStore(characterId: string): SaveMetadataStore {
  try {
    const raw = localStorage.getItem(getMetaKey(characterId));
    if (!raw) {
      return { slots: createEmptySlots() };
    }

    const parsed = JSON.parse(raw) as Partial<SaveMetadataStore>;
    if (!parsed || !Array.isArray(parsed.slots)) {
      return { slots: createEmptySlots() };
    }

    const slots = createEmptySlots();
    for (let index = 0; index < SLOTS_PER_CHARACTER; index++) {
      const slot = parsed.slots[index];
      if (isSaveSlotMetadata(slot, index)) {
        slot.mode ??= 'adventure' as SaveMode;
        slots[index] = slot;
      }
    }

    return { slots };
  }
  catch {
    return { slots: createEmptySlots() };
  }
}

function writeMetadata(characterId: string, index: number, metadata: SaveSlotMetadata | null): void {
  const store = loadMetadataStore(characterId);
  store.slots[index] = metadata;
  localStorage.setItem(getMetaKey(characterId), JSON.stringify(store));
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
    && (candidate.mode === 'permadeath' || candidate.mode === 'adventure' || candidate.mode === undefined)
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
  return Array.from<SaveSlotMetadata | null>({ length: SLOTS_PER_CHARACTER }).fill(null);
}

function assertValidSlot(index: number): void {
  if (!Number.isInteger(index) || index < 0 || index >= SLOTS_PER_CHARACTER) {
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
