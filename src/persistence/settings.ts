import type { DiceDisplayMode } from '@/mechanics/dice';
import type { LogCategory } from '@/ui/message-log';
import type { PanelState } from '@/ui/panel-manager';

import { clampPanelsToViewport, isStaticPanel, panels, resetDefaults } from '@/ui/panel-manager';
import { diceDisplayMode, logFilters, logViewMode, rendererType } from '@/ui/store';

/** Per-save-file settings that travel with the save blob (renderer choice, log filters, panel layout). */
export interface SessionSettings {
  logFilters: LogCategory[];
  logViewMode: 'compact' | 'detailed';
  panelLayout: Record<string, PanelState>;
  renderer: 'ascii' | 'tiles';
}

export interface GlobalPreferences {
  diceDisplay?: DiceDisplayMode;
}

const PREFERENCES_KEY = 'roguelike-preferences';

/** Snapshot current UI signal values into a SessionSettings object (for embedding in a save blob). */
export function collectSessionSettings(): SessionSettings {
  const staticOnly: Record<string, PanelState> = {};
  for (const [id, state] of Object.entries(panels.value)) {
    // DevTools is a transient dev-only panel — never travels with save blobs (plan L4).
    if (id === 'devtools')
      continue;
    if (isStaticPanel(id))
      staticOnly[id] = state;
  }
  return {
    logFilters: [...logFilters.value],
    logViewMode: logViewMode.value,
    panelLayout: structuredClone(staticOnly),
    renderer: rendererType.value,
  };
}

/** Restore SessionSettings into UI signals (called after loading a save). */
export function applySessionSettings(session: SessionSettings): void {
  rendererType.value = session.renderer;
  logFilters.value = new Set(session.logFilters);
  logViewMode.value = session.logViewMode;
  panels.value = { ...resetDefaults(), ...session.panelLayout };
  clampPanelsToViewport();
}

// Scaffolding for future global preferences
export function loadPreferences(): GlobalPreferences {
  try {
    const raw = localStorage.getItem(PREFERENCES_KEY);
    if (!raw)
      return {};
    const prefs = JSON.parse(raw) as GlobalPreferences;
    if (prefs.diceDisplay === 'dice' || prefs.diceDisplay === 'range')
      diceDisplayMode.value = prefs.diceDisplay;
    return prefs;
  }
  catch {
    return {};
  }
}

export function savePreferences(update: Partial<GlobalPreferences>): void {
  const existing = loadPreferences();
  localStorage.setItem(PREFERENCES_KEY, JSON.stringify({ ...existing, ...update }));
}
