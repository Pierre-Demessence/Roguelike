import type { LogCategory } from '@/ui/message-log';
import { panels, clampPanelsToViewport } from '@/ui/panel-manager';
import type { PanelId, PanelState } from '@/ui/panel-manager';
import { rendererType, logFilters, logViewMode } from '@/ui/store';

export interface SessionSettings {
  renderer: 'ascii' | 'tiles';
  logFilters: LogCategory[];
  logViewMode: 'compact' | 'detailed';
  panelLayout: Record<PanelId, PanelState>;
}

export interface GlobalPreferences {
  // Reserved for future global settings (volume, font size, keybindings, etc.)
}

const PREFERENCES_KEY = 'roguelike-preferences';

const OLD_KEYS = [
  'roguelike-renderer',
  'roguelike-log-filters',
  'roguelike-log-view-mode',
  'roguelike-panel-layout',
] as const;

export function migrateOldKeys(): void {
  for (const key of OLD_KEYS) {
    localStorage.removeItem(key);
  }
}

export function collectSessionSettings(): SessionSettings {
  return {
    renderer: rendererType.value,
    logFilters: [...logFilters.value],
    logViewMode: logViewMode.value,
    panelLayout: structuredClone(panels.value),
  };
}

export function applySessionSettings(session: SessionSettings): void {
  rendererType.value = session.renderer;
  logFilters.value = new Set(session.logFilters);
  logViewMode.value = session.logViewMode;
  panels.value = session.panelLayout;
  clampPanelsToViewport();
}

// Scaffolding for future global preferences
export function loadPreferences(): GlobalPreferences {
  try {
    const raw = localStorage.getItem(PREFERENCES_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as GlobalPreferences;
  } catch {
    return {};
  }
}

export function savePreferences(prefs: GlobalPreferences): void {
  localStorage.setItem(PREFERENCES_KEY, JSON.stringify(prefs));
}
