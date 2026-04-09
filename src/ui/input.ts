import type { ActionType } from '../types';

const KEY_MAP: Record<string, ActionType> = {
  ArrowUp: { type: 'move', dx: 0, dy: -1 },
  ArrowDown: { type: 'move', dx: 0, dy: 1 },
  ArrowLeft: { type: 'move', dx: -1, dy: 0 },
  ArrowRight: { type: 'move', dx: 1, dy: 0 },
  // Vi keys
  k: { type: 'move', dx: 0, dy: -1 },
  j: { type: 'move', dx: 0, dy: 1 },
  h: { type: 'move', dx: -1, dy: 0 },
  l: { type: 'move', dx: 1, dy: 0 },
  y: { type: 'move', dx: -1, dy: -1 },
  u: { type: 'move', dx: 1, dy: -1 },
  b: { type: 'move', dx: -1, dy: 1 },
  n: { type: 'move', dx: 1, dy: 1 },
  // Actions
  '.': { type: 'wait' },
  ',': { type: 'pickup' },
  g: { type: 'pickup' },
  '>': { type: 'descend' },
};

const NUMPAD_MAP: Record<string, ActionType> = {
  Numpad8: { type: 'move', dx: 0, dy: -1 },
  Numpad2: { type: 'move', dx: 0, dy: 1 },
  Numpad4: { type: 'move', dx: -1, dy: 0 },
  Numpad6: { type: 'move', dx: 1, dy: 0 },
  Numpad7: { type: 'move', dx: -1, dy: -1 },
  Numpad9: { type: 'move', dx: 1, dy: -1 },
  Numpad1: { type: 'move', dx: -1, dy: 1 },
  Numpad3: { type: 'move', dx: 1, dy: 1 },
  Numpad5: { type: 'wait' },
};

export function mapKeyToAction(event: KeyboardEvent): ActionType | null {
  if (event.key === 'F5') return { type: 'toggleRenderer' };

  // 1-9 for item use
  const num = parseInt(event.key);
  if (num >= 1 && num <= 9 && !event.code.startsWith('Numpad')) {
    return { type: 'useItem', itemIndex: num - 1 };
  }

  if (event.code.startsWith('Numpad')) {
    return NUMPAD_MAP[event.code] ?? null;
  }

  return KEY_MAP[event.key] ?? null;
}
