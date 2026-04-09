import { signal, computed } from '@preact/signals';
import type { GameState } from '@/types/system';

export type ScreenId = 'main-menu' | 'pause-menu' | 'settings-screen' | 'death-screen';

export interface DeathData {
  depth: number;
  kills: number;
}

export interface ScreenDataMap {
  'death-screen': DeathData;
}

type ScreenWithData = keyof ScreenDataMap;
type ScreenWithoutData = Exclude<ScreenId, ScreenWithData>;

export const RENDERER_PREF_KEY = 'roguelike-renderer';

export const screenStack = signal<ScreenId[]>(['main-menu']);
export const gameState = signal<GameState>('menu');
export const rendererType = signal<'ascii' | 'tiles'>(
  (localStorage.getItem(RENDERER_PREF_KEY) as 'ascii' | 'tiles') ?? 'tiles',
);
export const deathData = signal<DeathData | null>(null);

export const topScreen = computed(() => screenStack.value.at(-1) ?? null);

export function pushScreen<T extends ScreenWithData>(id: T, data: ScreenDataMap[T]): void;
export function pushScreen(id: ScreenWithoutData): void;
export function pushScreen(id: ScreenId, data?: ScreenDataMap[keyof ScreenDataMap]): void {
  if (topScreen.value === id) return;
  screenStack.value = [...screenStack.value, id];
  if (id === 'death-screen' && data) {
    deathData.value = data as DeathData;
  }
}

export function popScreen(): ScreenId | undefined {
  const stack = screenStack.value;
  if (stack.length === 0) return undefined;
  const removed = stack.at(-1);
  screenStack.value = stack.slice(0, -1);
  return removed;
}

export function popAllScreens(): void {
  screenStack.value = [];
}
