import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createCharacter,
  getCharacter,
  listCharacters,
} from '@/persistence/character-registry';
import { listSlots, saveToSlot } from '@/persistence/save-slots';

const store = new Map<string, string>();
const mockLocalStorage = {
  clear: () => { store.clear(); },
  getItem: (key: string) => store.get(key) ?? null,
  key: (i: number) => [...store.keys()][i] ?? null,
  get length() { return store.size; },
  removeItem: (key: string) => { store.delete(key); },
  setItem: (key: string, value: string) => { store.set(key, value); },
};

beforeEach(() => {
  vi.stubGlobal('localStorage', mockLocalStorage);
  vi.stubGlobal('crypto', { randomUUID: () => `${Math.random().toString(36).slice(2)}-${Date.now()}` });
});

afterEach(() => {
  store.clear();
  vi.unstubAllGlobals();
});

describe('permadeath save-mode integration', () => {
  it('createCharacter uses provided mode (permadeath)', () => {
    const char = createCharacter('Hero', 'permadeath');
    expect(char.mode).toBe('permadeath');
  });

  it('createCharacter accepts adventure mode', () => {
    const char = createCharacter('Hero', 'adventure');
    expect(char.mode).toBe('adventure');
  });

  it('listSlots returns only auto-save slot for permadeath character', () => {
    const char = createCharacter('Hero', 'permadeath');
    const slots = listSlots(char.id);
    expect(slots).toHaveLength(1);
    expect(slots[0].isAutoSave).toBe(true);
    expect(slots[0].index).toBe(0);
  });

  it('listSlots returns both slots for adventure character', () => {
    const char = createCharacter('Hero', 'adventure');
    const slots = listSlots(char.id);
    expect(slots).toHaveLength(2);
    expect(slots[0].isAutoSave).toBe(true);
    expect(slots[1].isAutoSave).toBe(false);
    expect(slots[1].canManualSave).toBe(true);
  });

  it('normalizes legacy records without mode to adventure', () => {
    const record = { id: 'legacy-1', name: 'OldHero', createdAt: '2024-01-01' };
    localStorage.setItem('roguelike_characters', JSON.stringify([record]));
    const chars = listCharacters();
    expect(chars[0].mode).toBe('adventure');
  });

  it('getCharacter returns mode for created character', () => {
    const char = createCharacter('Hero', 'permadeath');
    const found = getCharacter(char.id);
    expect(found?.mode).toBe('permadeath');
  });

  it('saveToSlot rejects manual save for permadeath character', async () => {
    const char = createCharacter('Hero', 'permadeath');
    const mockEngine = {
      getSerializableState: () => { throw new Error('should not be called'); },
      loadFromState: () => {},
    };
    await expect(saveToSlot(char.id, 1, mockEngine)).rejects.toThrow(/manual saves/i);
  });

  it('saveToSlot allows auto-save for permadeath character', async () => {
    const char = createCharacter('Hero', 'permadeath');
    await expect(saveToSlot(char.id, 0, {
      getSerializableState: () => { throw new Error('mock stop'); },
      loadFromState: () => {},
    })).rejects.toThrow('mock stop');
  });
});
