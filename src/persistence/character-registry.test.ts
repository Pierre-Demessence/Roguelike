import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createCharacter,
  deleteCharacter,
  getSlotKey,
  listCharacters,
} from '@/persistence/character-registry';
import { generateName } from '@/persistence/name-generator';
import { storage } from '@/persistence/storage-provider';

vi.mock('@/persistence/storage-provider', () => ({
  storage: {
    delete: vi.fn().mockResolvedValue(undefined),
    listSaves: vi.fn().mockResolvedValue([]),
  },
}));

beforeEach(() => {
  vi.stubGlobal('crypto', { randomUUID: () => `${Math.random().toString(36).slice(2)}-${Date.now()}` });
  vi.mocked(storage.listSaves).mockResolvedValue([]);
  vi.mocked(storage.delete).mockResolvedValue(undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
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
  it('starts empty', async () => {
    expect(await listCharacters()).toEqual([]);
  });

  it('creates a character with an id, name, and mode', () => {
    const char = createCharacter('Hero', 'permadeath');
    expect(char.id).toBeTruthy();
    expect(char.name).toBe('Hero');
    expect(char.mode).toBe('permadeath');
  });

  it('derives character list from save headers', async () => {
    vi.mocked(storage.listSaves).mockResolvedValue([
      { header: { characterId: 'char1', characterName: 'Hero A', mode: 'permadeath' }, key: 'roguelike_save_char1_0' },
      { header: { characterId: 'char2', characterName: 'Hero B', mode: 'adventure' }, key: 'roguelike_save_char2_0' },
      { header: { characterId: 'char1', characterName: 'Hero A', mode: 'permadeath' }, key: 'roguelike_save_char1_1' },
    ]);
    const chars = await listCharacters();
    expect(chars).toHaveLength(2);
    expect(chars[0]).toEqual({ id: 'char1', name: 'Hero A', mode: 'permadeath' });
    expect(chars[1]).toEqual({ id: 'char2', name: 'Hero B', mode: 'adventure' });
  });

  it('deduplicates by characterId', async () => {
    vi.mocked(storage.listSaves).mockResolvedValue([
      { header: { characterId: 'x', characterName: 'X', mode: 'adventure' }, key: 'roguelike_save_x_0' },
      { header: { characterId: 'x', characterName: 'X', mode: 'adventure' }, key: 'roguelike_save_x_1' },
    ]);
    expect(await listCharacters()).toHaveLength(1);
  });

  it('skips entries with invalid headers', async () => {
    vi.mocked(storage.listSaves).mockResolvedValue([
      { header: { characterId: 'a', characterName: 'A', mode: 'adventure' }, key: 'roguelike_save_a_0' },
      { header: { noCharacterId: true }, key: 'roguelike_save_b_0' },
      { header: null, key: 'roguelike_save_c_0' },
    ]);
    expect(await listCharacters()).toHaveLength(1);
  });

  it('deletes a character and all its save slots', async () => {
    await deleteCharacter('char1');
    expect(storage.delete).toHaveBeenCalledWith('roguelike_save_char1_0');
    expect(storage.delete).toHaveBeenCalledWith('roguelike_save_char1_1');
    expect(storage.delete).toHaveBeenCalledTimes(2);
  });

  it('uses the provided name', () => {
    const a = createCharacter('Alpha', 'permadeath');
    const b = createCharacter('Beta', 'adventure');
    expect(a.name).toBe('Alpha');
    expect(b.name).toBe('Beta');
  });

  it('produces correct slot keys', () => {
    const id = 'abc-123';
    expect(getSlotKey(id, 0)).toBe('roguelike_save_abc-123_0');
    expect(getSlotKey(id, 1)).toBe('roguelike_save_abc-123_1');
  });
});
