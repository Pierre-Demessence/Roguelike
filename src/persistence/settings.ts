import type { LogCategory } from '@/ui/message-log';
import type { PanelId, PanelState } from '@/ui/panel-manager';

import { clampPanelsToViewport, panels } from '@/ui/panel-manager';
import { logFilters, logViewMode, rendererType } from '@/ui/store';

/** Per-save-file settings that travel with the save blob (renderer choice, log filters, panel layout). */
export interface SessionSettings {
  logFilters: LogCategory[];
  logViewMode: 'compact' | 'detailed';
  panelLayout: Record<PanelId, PanelState>;
  renderer: 'ascii' | 'tiles';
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

/** Snapshot current UI signal values into a SessionSettings object (for embedding in a save blob). */
export function collectSessionSettings(): SessionSettings {
  return {
    logFilters: [...logFilters.value],
    logViewMode: logViewMode.value,
    panelLayout: structuredClone(panels.value),
    renderer: rendererType.value,
  };
}

/** Restore SessionSettings into UI signals (called after loading a save). */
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
    if (!raw)
      return {};
    return JSON.parse(raw) as GlobalPreferences;
  }
  catch {
    return {};
  }
}

export function savePreferences(prefs: GlobalPreferences): void {
  localStorage.setItem(PREFERENCES_KEY, JSON.stringify(prefs));
}
