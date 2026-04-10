import type { ActionType } from '@/types';

const KEY_MAP: Record<string, ActionType> = {
  ArrowUp: { type: 'move', dx: 0, dy: -1 },
  ArrowDown: { type: 'move', dx: 0, dy: 1 },
  ArrowLeft: { type: 'move', dx: -1, dy: 0 },
  ArrowRight: { type: 'move', dx: 1, dy: 0 },
  '.': { type: 'wait' },
  ',': { type: 'pickup' },
  g: { type: 'pickup' },
  '>': { type: 'descend' },
};

export function mapKeyToAction(event: KeyboardEvent): ActionType | null {
  if (event.key === 'F5') return { type: 'toggleRenderer' };

  return KEY_MAP[event.key] ?? null;
}
