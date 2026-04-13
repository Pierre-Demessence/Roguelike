import type { SaveMode } from './save-mode';

import { generateName } from './name-generator';
import { DEFAULT_SAVE_MODE } from './save-mode';

export interface CharacterRecord {
  id: string;
  name: string;
  createdAt: string;
  mode: SaveMode;
}

const REGISTRY_KEY = 'roguelike_characters';
export const MAX_CHARACTERS = 10;
export const SLOTS_PER_CHARACTER = 2;
export const AUTO_SAVE_SLOT = 0;
export const MANUAL_SAVE_SLOT = 1;

export function listCharacters(): CharacterRecord[] {
  try {
    const raw = localStorage.getItem(REGISTRY_KEY);
    if (!raw)
      return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed))
      return [];
    return parsed.filter(isCharacterRecord).map(normalizeRecord);
  }
  catch {
    return [];
  }
}

export function getCharacter(id: string): CharacterRecord | null {
  return listCharacters().find(c => c.id === id) ?? null;
}

export function createCharacter(mode: SaveMode = DEFAULT_SAVE_MODE): CharacterRecord {
  const existing = listCharacters();
  if (existing.length >= MAX_CHARACTERS) {
    throw new Error(`Maximum of ${MAX_CHARACTERS} characters reached. Delete a character to start a new game.`);
  }

  const usedNames = new Set(existing.map(c => c.name));
  const record: CharacterRecord = {
    id: crypto.randomUUID(),
    name: generateName(usedNames),
    createdAt: new Date().toISOString(),
    mode,
  };

  try {
    writeRegistry([...existing, record]);
  }
  catch (error) {
    if (error instanceof DOMException && error.name === 'QuotaExceededError') {
      throw new Error('Cannot create character because local storage is full.');
    }
    throw error;
  }
  return record;
}

export function deleteCharacter(id: string): void {
  const existing = listCharacters();
  const filtered = existing.filter(c => c.id !== id);

  for (let slot = 0; slot < SLOTS_PER_CHARACTER; slot++) {
    const key = getSlotKey(id, slot);
    localStorage.removeItem(key);
  }
  localStorage.removeItem(getMetaKey(id));

  writeRegistry(filtered);
}

export function getSlotKey(characterId: string, slotIndex: number): string {
  return `roguelike_save_${characterId}_${slotIndex}`;
}

export function getMetaKey(characterId: string): string {
  return `roguelike_meta_${characterId}`;
}

function writeRegistry(characters: CharacterRecord[]): void {
  localStorage.setItem(REGISTRY_KEY, JSON.stringify(characters));
}

function isCharacterRecord(value: unknown): value is CharacterRecord {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return false;
  const c = value as Partial<CharacterRecord>;
  return typeof c.id === 'string'
    && typeof c.name === 'string'
    && typeof c.createdAt === 'string'
    && Number.isFinite(Date.parse(c.createdAt));
}

// Backfill missing `mode` for legacy records created before permadeath support
function normalizeRecord(value: CharacterRecord): CharacterRecord {
  if (!value.mode) {
    return { ...value, mode: 'adventure' as SaveMode };
  }
  return value;
}
