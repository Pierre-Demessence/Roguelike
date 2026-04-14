import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createCharacter,
} from '@/persistence/character-registry';
import { saveMode } from '@/persistence/save-mode';
import { buildSlotView, saveToSlot } from '@/persistence/save-slots';
import { storage } from '@/persistence/storage-provider';

vi.mock('@/persistence/storage-provider', () => ({
  storage: {
    delete: vi.fn().mockResolvedValue(undefined),
    listSaves: vi.fn().mockResolvedValue([]),
    load: vi.fn().mockResolvedValue(null),
    rawDelete: vi.fn().mockResolvedValue(undefined),
    rawKeys: vi.fn().mockResolvedValue([]),
    rawRead: vi.fn().mockResolvedValue(null),
    rawWrite: vi.fn().mockResolvedValue(undefined),
    recoverOrphans: vi.fn().mockResolvedValue(undefined),
    save: vi.fn().mockResolvedValue(undefined),
  },
}));

beforeEach(() => {
  vi.stubGlobal('crypto', { randomUUID: () => `${Math.random().toString(36).slice(2)}-${Date.now()}` });
  vi.mocked(storage.listSaves).mockResolvedValue([]);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  saveMode.value = 'permadeath';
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

  it('buildSlotView returns only auto-save slot for permadeath character', () => {
    const slots = buildSlotView('char1', [
      { canManualSave: false, characterId: 'char1', index: 0, isAutoSave: true, metadata: { mode: 'permadeath' } as any },
    ]);
    expect(slots).toHaveLength(1);
    expect(slots[0].isAutoSave).toBe(true);
    expect(slots[0].index).toBe(0);
  });

  it('buildSlotView returns both slots for adventure character', () => {
    const slots = buildSlotView('char1', [
      { canManualSave: false, characterId: 'char1', index: 0, isAutoSave: true, metadata: { mode: 'adventure' } as any },
    ]);
    expect(slots).toHaveLength(2);
    expect(slots[0].isAutoSave).toBe(true);
    expect(slots[1].isAutoSave).toBe(false);
    expect(slots[1].canManualSave).toBe(true);
  });

  it('saveToSlot rejects manual save for permadeath mode', async () => {
    saveMode.value = 'permadeath';
    const mockEngine = {
      getSerializableState: () => { throw new Error('should not be called'); },
      loadFromState: () => {},
    };
    await expect(saveToSlot('char1', 1, mockEngine)).rejects.toThrow(/manual saves/i);
  });

  it('saveToSlot allows auto-save for permadeath mode', async () => {
    saveMode.value = 'permadeath';
    await expect(saveToSlot('char1', 0, {
      getSerializableState: () => { throw new Error('mock stop'); },
      loadFromState: () => {},
    })).rejects.toThrow('mock stop');
  });
});

describe('listAllSaves', () => {
  it('sorts saves by savedAt descending (most recent first)', async () => {
    const old = new Date(Date.now() - 60000).toISOString();
    const recent = new Date().toISOString();
    vi.mocked(storage.listSaves).mockResolvedValue([
      { header: { characterId: 'a', characterName: 'A', index: 0, mode: 'adventure', savedAt: old } as any, key: 'roguelike_save_a_0' },
      { header: { characterId: 'b', characterName: 'B', index: 0, mode: 'adventure', savedAt: recent } as any, key: 'roguelike_save_b_0' },
    ]);

    const { listAllSaves } = await import('@/persistence/save-slots');
    const saves = await listAllSaves();
    expect(saves[0].metadata?.savedAt).toBe(recent);
    expect(saves[1].metadata?.savedAt).toBe(old);
  });
});
