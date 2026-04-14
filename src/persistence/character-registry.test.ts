import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createCharacter,
  deleteCharacter,
  getCharacter,
  getMetaKey,
  getSlotKey,
  listCharacters,
  MAX_CHARACTERS,
} from '@/persistence/character-registry';
import { generateName } from '@/persistence/name-generator';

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

describe('name-generator', () => {
  it('generates a name', () => {
    const name = generateName(new Set());
    expect(typeof name).toBe('string');
    expect(name.length).toBeGreaterThan(0);
  });

  it('avoids used names', () => {
    const used = new Set<string>();
    for (let i = 0; i < 20; i++) {
      const name = generateName(used);
      expect(used.has(name)).toBe(false);
      used.add(name);
    }
  });

  it('appends roman numerals when all names taken', () => {
    const used = new Set<string>();
    for (let i = 0; i < 200; i++) {
      used.add(generateName(used));
    }
    const overflow = generateName(used);
    expect(overflow).toMatch(/.+ [IVXLCDM]+$/);
  });
});

describe('character-registry', () => {
  it('starts empty', () => {
    expect(listCharacters()).toEqual([]);
  });

  it('creates a character with an id, name, and createdAt', () => {
    const char = createCharacter('Hero', 'permadeath');
    expect(char.id).toBeTruthy();
    expect(char.name).toBe('Hero');
    expect(char.createdAt).toBeTruthy();
  });

  it('lists created characters', () => {
    createCharacter('Hero A', 'permadeath');
    createCharacter('Hero B', 'permadeath');
    expect(listCharacters()).toHaveLength(2);
  });

  it('gets a character by id', () => {
    const char = createCharacter('Hero', 'permadeath');
    expect(getCharacter(char.id)).toEqual(char);
  });

  it('returns null for unknown id', () => {
    expect(getCharacter('nonexistent')).toBeNull();
  });

  it('enforces MAX_CHARACTERS limit', () => {
    for (let i = 0; i < MAX_CHARACTERS; i++) {
      createCharacter(`Hero ${i}`, 'permadeath');
    }
    expect(() => createCharacter('Overflow', 'permadeath')).toThrow(/maximum/i);
  });

  it('deletes a character and its data', async () => {
    const char = createCharacter('Hero', 'permadeath');

    localStorage.setItem(getSlotKey(char.id, 0), 'blob0');
    localStorage.setItem(getSlotKey(char.id, 1), 'blob1');
    localStorage.setItem(getMetaKey(char.id), 'meta');

    await deleteCharacter(char.id);

    expect(listCharacters()).toHaveLength(0);
    expect(localStorage.getItem(getSlotKey(char.id, 0))).toBeNull();
    expect(localStorage.getItem(getSlotKey(char.id, 1))).toBeNull();
    expect(localStorage.getItem(getMetaKey(char.id))).toBeNull();
  });

  it('uses the provided name', () => {
    const a = createCharacter('Alpha', 'permadeath');
    const b = createCharacter('Beta', 'adventure');
    expect(a.name).toBe('Alpha');
    expect(b.name).toBe('Beta');
  });

  it('survives corrupt registry JSON gracefully', () => {
    localStorage.setItem('roguelike_characters', '{bad json');
    expect(listCharacters()).toEqual([]);
  });

  it('produces correct slot keys', () => {
    const id = 'abc-123';
    expect(getSlotKey(id, 0)).toBe('roguelike_save_abc-123_0');
    expect(getSlotKey(id, 1)).toBe('roguelike_save_abc-123_1');
  });

  it('produces correct meta keys', () => {
    const id = 'abc-123';
    expect(getMetaKey(id)).toBe('roguelike_meta_abc-123');
  });
});
