import { signal } from '@preact/signals';

export type SaveMode = 'permadeath' | 'adventure';

export const DEFAULT_SAVE_MODE: SaveMode = 'permadeath';

export const saveMode = signal<SaveMode>(DEFAULT_SAVE_MODE);

export function canManualSave(mode: SaveMode): boolean {
  return mode === 'adventure';
}
