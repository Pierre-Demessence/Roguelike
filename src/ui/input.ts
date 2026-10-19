import type { ActionType } from '@/types';

const KEY_MAP: Record<string, ActionType> = {
  ',': { type: 'pickup' },
  '.': { type: 'wait' },
  '>': { type: 'descend' },
  'ArrowDown': { dx: 0, dy: 1, type: 'move' },
  'ArrowLeft': { dx: -1, dy: 0, type: 'move' },
  'ArrowRight': { dx: 1, dy: 0, type: 'move' },
  'ArrowUp': { dx: 0, dy: -1, type: 'move' },
  'g': { type: 'pickup' },
};

const MODIFIER_KEYS = new Set(['Alt', 'AltGraph', 'Control', 'Meta', 'Shift']);

type KeyLike = Pick<KeyboardEvent, 'altKey' | 'ctrlKey' | 'key' | 'metaKey'> & { getModifierState?: (key: string) => boolean };

/**
 * True for key presses the game must not react to: a modifier key on its own
 * (it would cancel an auto-path) and Ctrl/Alt/Meta chords (browser and OS
 * shortcuts such as Ctrl+F or Ctrl+C). Shift is a plain modifier here because
 * several layouts type `>` and `.` with it. Windows reports AltGr as Ctrl+Alt,
 * so a chord with AltGraph active is a typed character, not a shortcut.
 */
export function isIgnoredKey(event: KeyLike): boolean {
  if (MODIFIER_KEYS.has(event.key))
    return true;
  if (event.getModifierState?.('AltGraph'))
    return false;
  return event.ctrlKey || event.metaKey || event.altKey;
}

export function mapKeyToAction(event: KeyboardEvent): ActionType | null {
  if (event.key === 'F5')
    return { type: 'toggleRenderer' };

  return KEY_MAP[event.key] ?? null;
}
