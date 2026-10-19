import type { SaveBlob } from './save-load';
import type { SaveMode } from './save-mode';
import type { Game } from '@/game/game';

import { getGameClass, getRace } from '@/content/registry';

import { withCharacterLock } from './character-lock';
import { AUTO_SAVE_SLOT, getSlotKey, SLOTS_PER_CHARACTER } from './character-registry';
import { parseSaveBlob, SAVE_VERSION } from './save-load';
import { canManualSave, saveMode } from './save-mode';
import { storage } from './storage-provider';

export { AUTO_SAVE_SLOT } from './character-registry';
export const MANUAL_SAVE_SLOT = 1;
export const AUTO_SAVE_LABEL = 'Auto-save';
export const SAVE_KEY_PATTERN = /^roguelike_save_/;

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

type SaveEngine = Pick<Game, 'getSerializableState' | 'loadFromState'>;

/** Build a per-character slot view (including empty slots) from pre-fetched save data. */
export function buildSlotView(characterId: string, allSaves: SaveSlotSummary[]): SaveSlotSummary[] {
  const forChar = allSaves.filter(s => s.characterId === characterId);
  const mode = forChar[0]?.metadata?.mode ?? 'adventure';
  const allowManual = canManualSave(mode);

  return Array.from({ length: SLOTS_PER_CHARACTER }, (_, index) => {
    const existing = forChar.find(s => s.index === index);
    return existing ?? {
      canManualSave: index !== AUTO_SAVE_SLOT && allowManual,
      characterId,
      index,
      isAutoSave: index === AUTO_SAVE_SLOT,
      metadata: null,
    };
  }).filter(slot => slot.isAutoSave || allowManual);
}

/** Scan storage for all save envelopes and return summaries sorted by most recent first. */
export async function listAllSaves(): Promise<SaveSlotSummary[]> {
  const entries = await storage.listSaves(SAVE_KEY_PATTERN);
  const summaries: SaveSlotSummary[] = [];

  for (const { header } of entries) {
    if (!isSaveHeader(header))
      continue;
    const meta = header as SaveSlotMetadata;
    summaries.push({
      canManualSave: meta.index !== AUTO_SAVE_SLOT && canManualSave(meta.mode),
      characterId: meta.characterId,
      index: meta.index,
      isAutoSave: meta.index === AUTO_SAVE_SLOT,
      metadata: meta,
    });
  }

  summaries.sort((a, b) => {
    const aTime = Date.parse(a.metadata?.savedAt ?? '');
    const bTime = Date.parse(b.metadata?.savedAt ?? '');
    return bTime - aTime;
  });

  return summaries;
}

export async function getMostRecentSlot(): Promise<SaveSlotSummary | null> {
  const all = await listAllSaves();
  return all[0] ?? null;
}

export async function saveToSlot(characterId: string, index: number, engine: SaveEngine): Promise<SaveSlotMetadata> {
  assertValidSlot(index);

  const mode = saveMode.value;
  if (index !== AUTO_SAVE_SLOT && !canManualSave(mode)) {
    throw new Error('Manual saves are not available in permadeath mode.');
  }

  const blob: SaveBlob = {
    ...engine.getSerializableState(),
    characterId,
    mode,
    savedAt: new Date().toISOString(),
  };

  const metadata = createMetadata(characterId, index, blob);

  // The blob above is a snapshot taken now; only the write waits for earlier work on this character.
  try {
    await withCharacterLock(characterId, () => storage.save(getSlotKey(characterId, index), JSON.stringify(blob), metadata));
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
    await withCharacterLock(characterId, () => storage.delete(getSlotKey(characterId, index)));
  }
  catch (error) {
    throw toStorageError(error);
  }
}

function createMetadata(
  characterId: string,
  index: number,
  blob: SaveBlob,
): SaveSlotMetadata {
  const playerEntry = blob.world.fighters.find(([entityId]) => entityId === blob.engine.playerId);
  const playerFighter = playerEntry?.[1];
  const playerRenderable = blob.world.renderables.find(([entityId]) => entityId === blob.engine.playerId)?.[1];
  const characterName = playerRenderable?.name ?? 'Unknown';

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
    name: index === AUTO_SAVE_SLOT ? AUTO_SAVE_LABEL : 'Manual Save',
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

function isSaveHeader(value: unknown): value is SaveSlotMetadata {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return false;
  const c = value as Partial<SaveSlotMetadata>;
  return typeof c.characterId === 'string'
    && typeof c.savedAt === 'string'
    && typeof c.index === 'number';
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
