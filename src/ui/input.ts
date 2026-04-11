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

export function mapKeyToAction(event: KeyboardEvent): ActionType | null {
  if (event.key === 'F5')
    return { type: 'toggleRenderer' };

  return KEY_MAP[event.key] ?? null;
}
