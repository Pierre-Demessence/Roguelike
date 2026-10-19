import type { SaveBlob } from './save-load';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { deleteCharacter, getSlotKey } from './character-registry';
import { saveMode } from './save-mode';
import { deleteSlot, saveToSlot } from './save-slots';

const disk = vi.hoisted(() => ({
  files: new Map<string, string>(),
  /** Resolved by the test to let an in-flight write land. */
  gate: Promise.resolve() as Promise<void>,
}));

vi.mock('./storage-provider', () => ({
  storage: {
    delete: vi.fn(async (key: string) => {
      disk.files.delete(key);
    }),
    save: vi.fn(async (key: string, data: string) => {
      await disk.gate;
      disk.files.set(key, data);
    }),
  },
}));

/** Just enough of a blob for `saveToSlot` to build its metadata. */
function fakeEngine() {
  const blob = {
    engine: { dungeonLevel: 1, elapsedTime: 0, killCount: 0, playerId: 1 },
    savedAt: new Date().toISOString(),
    world: {
      fighters: [[1, { hp: 5, level: 1, maxHp: 5, raceId: 'human' }]],
      renderables: [[1, { name: 'Hero', glyph: '@' }]],
    },
  } as unknown as SaveBlob;
  return { getSerializableState: () => blob, loadFromState: () => {} };
}

function holdWrites(): () => void {
  let release!: () => void;
  disk.gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  return release;
}

beforeEach(() => {
  saveMode.value = 'adventure';
  disk.files.clear();
  disk.gate = Promise.resolve();
});

describe('saves racing a delete', () => {
  it('a character delete issued while an autosave is in flight leaves nothing behind', async () => {
    const release = holdWrites();
    const saving = saveToSlot('hero', 0, fakeEngine());
    const deleting = deleteCharacter('hero');

    release();
    await Promise.all([saving, deleting]);

    expect([...disk.files.keys()]).toEqual([]);
  });

  it('a slot delete issued while a save to that slot is in flight leaves nothing behind', async () => {
    const release = holdWrites();
    const saving = saveToSlot('hero', 1, fakeEngine());
    const deleting = deleteSlot('hero', 1);

    release();
    await Promise.all([saving, deleting]);

    expect(disk.files.has(getSlotKey('hero', 1))).toBe(false);
  });

  it('does not make saves of different characters wait for each other', async () => {
    const release = holdWrites();
    const saving = saveToSlot('hero', 0, fakeEngine());
    await deleteCharacter('someone-else');

    release();
    await saving;

    expect(disk.files.has(getSlotKey('hero', 0))).toBe(true);
  });

  it('keeps serving the character after a failed write', async () => {
    const { storage } = await import('./storage-provider');
    vi.mocked(storage.save).mockRejectedValueOnce(new Error('disk full'));

    await expect(saveToSlot('hero', 0, fakeEngine())).rejects.toThrow('disk full');
    await saveToSlot('hero', 0, fakeEngine());

    expect(disk.files.has(getSlotKey('hero', 0))).toBe(true);
  });
});
