import { signal, computed } from '@preact/signals';
import type { GameState } from '@/types/system';

export const screenStack = signal<string[]>(['main-menu']);
export const gameState = signal<GameState>('menu');
export const rendererType = signal<'ascii' | 'tiles'>(
  (localStorage.getItem('roguelike-renderer') as 'ascii' | 'tiles') ?? 'tiles',
);
export const deathData = signal<{ depth: number; kills: number } | null>(null);

export const topScreen = computed(() => screenStack.value.at(-1) ?? null);

export function pushScreen(id: string, data?: Record<string, unknown>): void {
  if (topScreen.value === id) return;
  screenStack.value = [...screenStack.value, id];
  if (id === 'death-screen' && data) {
    deathData.value = data as { depth: number; kills: number };
  }
}

export function popScreen(): string | undefined {
  const stack = screenStack.value;
  if (stack.length === 0) return undefined;
  const removed = stack.at(-1);
  screenStack.value = stack.slice(0, -1);
  return removed;
}

export function popAllScreens(): void {
  screenStack.value = [];
}
