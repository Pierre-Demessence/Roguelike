import { describe, expect, it } from 'vitest';

import { parseSaveBlob, SAVE_VERSION } from '@/persistence/save-load';

function makeValidSaveJson(version: number): string {
  return JSON.stringify({
    engine: { dungeonLevel: 1, elapsedTime: 0, killCount: 0, playerId: 0, state: 'playing', turnNumber: 1 },
    log: { maxMessages: 100, messages: [], turn: 0 },
    map: { height: 10, rooms: [], tiles: [], width: 10 },
    savedAt: new Date().toISOString(),
    version,
    world: { nextId: 1 },
  });
}

describe('parseSaveBlob integration', () => {
  it('accepts a blob at current SAVE_VERSION', () => {
    const blob = parseSaveBlob(makeValidSaveJson(SAVE_VERSION));
    expect(blob.version).toBe(SAVE_VERSION);
  });

  it('rejects a blob with a version that has no migration path', () => {
    expect(() => parseSaveBlob(makeValidSaveJson(999))).toThrow();
  });
});
