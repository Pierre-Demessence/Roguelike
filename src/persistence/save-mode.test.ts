import { describe, expect, it } from 'vitest';

import { canManualSave, DEFAULT_SAVE_MODE, saveMode } from '@/persistence/save-mode';

describe('save-mode', () => {
  it('defaults to permadeath', () => {
    expect(DEFAULT_SAVE_MODE).toBe('permadeath');
    expect(saveMode.value).toBe('permadeath');
  });

  it('canManualSave returns true only for adventure', () => {
    expect(canManualSave('adventure')).toBe(true);
    expect(canManualSave('permadeath')).toBe(false);
  });
});
