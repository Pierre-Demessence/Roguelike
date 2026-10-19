import type { SaveMode } from './save-mode';

import { withCharacterLock } from './character-lock';
import { storage } from './storage-provider';

export interface CharacterRecord {
  id: string;
  name: string;
  mode: SaveMode;
}

export const MAX_CHARACTERS = 0; // 0 for unlimited
export const SLOTS_PER_CHARACTER = 2;
export const AUTO_SAVE_SLOT = 0;
export const MANUAL_SAVE_SLOT = 1;
export const SAVE_KEY_PATTERN = /^roguelike_save_/;

export async function listCharacters(): Promise<CharacterRecord[]> {
  const entries = await storage.listSaves(SAVE_KEY_PATTERN);
  const charMap = new Map<string, CharacterRecord>();

  for (const { header } of entries) {
    const meta = header as Partial<{ characterId: string; characterName: string; mode: SaveMode }>;
    if (typeof meta?.characterId !== 'string')
      continue;
    if (charMap.has(meta.characterId))
      continue;

    charMap.set(meta.characterId, {
      id: meta.characterId,
      name: typeof meta.characterName === 'string' ? meta.characterName : 'Unknown',
      mode: meta.mode === 'permadeath' || meta.mode === 'adventure' ? meta.mode : 'adventure',
    });
  }

  return [...charMap.values()];
}

export function createCharacter(name: string, mode: SaveMode): CharacterRecord {
  return {
    id: crypto.randomUUID(),
    name,
    mode,
  };
}

/** Runs after any save still being written for this character, so a late write cannot recreate it. */
export function deleteCharacter(id: string): Promise<void> {
  return withCharacterLock(id, async () => {
    for (let slot = 0; slot < SLOTS_PER_CHARACTER; slot++) {
      await storage.delete(getSlotKey(id, slot));
    }
  });
}

export function getSlotKey(characterId: string, slotIndex: number): string {
  return `roguelike_save_${characterId}_${slotIndex}`;
}
