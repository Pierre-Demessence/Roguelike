import { signal, computed } from '@preact/signals';
import type { GameState } from '@/types/system';
import type { EquipmentSlot } from '@/components/equipment';
import type { LogCategory, LogImportance } from '@/ui/message-log';

export type ScreenId = 'main-menu' | 'pause-menu' | 'settings-screen' | 'death-screen' | 'save-screen' | 'load-screen';

export interface DeathData {
  depth: number;
  kills: number;
}

export interface ScreenDataMap {
  'death-screen': DeathData;
}

type ScreenWithData = keyof ScreenDataMap;
type ScreenWithoutData = Exclude<ScreenId, ScreenWithData>;

export interface EquipmentSlotInfo {
  name: string | null;
  glyph: string | null;
  fgColor: string | null;
  entityId: number | null;
}

export interface InventoryItemInfo {
  entityId: number;
  name: string;
  glyph: string;
  fgColor: string;
  equippableSlot: EquipmentSlot | null;
}

export interface PlayerStatus {
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  str: number;
  dex: number;
  int: number;
  effectiveAc: number;
  effectiveEv: number;
  dungeonLevel: number;
  equipment: {
    mainHand: EquipmentSlotInfo;
    offHand: EquipmentSlotInfo;
    body: EquipmentSlotInfo;
    head: EquipmentSlotInfo;
    feet: EquipmentSlotInfo;
  };
  inventoryItems: InventoryItemInfo[];
}

export interface LogEntry {
  id: number;
  text: string;
  color: string;
  count: number;
  turn: number;
  category: LogCategory;
  importance: LogImportance;
  detail?: string;
}

export const LOG_FILTERS_KEY = 'roguelike-log-filters';
export const LOG_VIEW_MODE_KEY = 'roguelike-log-view-mode';

export const RENDERER_PREF_KEY = 'roguelike-renderer';

export const screenStack = signal<ScreenId[]>(['main-menu']);
export const gameState = signal<GameState>('menu');
export const rendererType = signal<'ascii' | 'tiles'>(
  (localStorage.getItem(RENDERER_PREF_KEY) as 'ascii' | 'tiles') ?? 'tiles',
);
export const deathData = signal<DeathData | null>(null);
export const playerStatus = signal<PlayerStatus | null>(null);
export const logMessages = signal<LogEntry[]>([]);
export const hoveredTile = signal<{ x: number; y: number } | null>(null);

function loadLogFilters(): Set<LogCategory> {
  try {
    const raw = localStorage.getItem(LOG_FILTERS_KEY);
    if (!raw) return new Set();
    return new Set(JSON.parse(raw) as LogCategory[]);
  } catch {
    return new Set();
  }
}

function loadLogViewMode(): 'compact' | 'detailed' {
  const raw = localStorage.getItem(LOG_VIEW_MODE_KEY);
  return raw === 'compact' ? 'compact' : 'detailed';
}

export const logFilters = signal<Set<LogCategory>>(loadLogFilters());
export const logSearchQuery = signal('');
export const logViewMode = signal<'compact' | 'detailed'>(loadLogViewMode());

export const filteredLogMessages = computed(() => {
  const msgs = logMessages.value;
  const filters = logFilters.value;
  const query = logSearchQuery.value.toLowerCase();

  return msgs.filter((m) => {
    if (filters.size > 0 && !filters.has(m.category)) return false;
    if (query && !m.text.toLowerCase().includes(query)) return false;
    return true;
  });
});

export function toggleLogFilter(cat: LogCategory): void {
  const next = new Set(logFilters.value);
  if (next.has(cat)) next.delete(cat);
  else next.add(cat);
  logFilters.value = next;
  try {
    localStorage.setItem(LOG_FILTERS_KEY, JSON.stringify([...next]));
  } catch { /* quota exceeded — non-critical */ }
}

export function toggleLogViewMode(): void {
  const next = logViewMode.value === 'compact' ? 'detailed' : 'compact';
  logViewMode.value = next;
  try {
    localStorage.setItem(LOG_VIEW_MODE_KEY, next);
  } catch { /* quota exceeded — non-critical */ }
}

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
