import { signal } from '@preact/signals';

import { HUD_STRIP_HEIGHT } from '@/ui/snap';

export type PanelId = 'character' | 'inventory' | 'message-log' | 'launcher';

/** Serializable state for a floating UI panel — persisted in save files via SessionSettings. */
export interface PanelState {
  bgOpacity: number;
  collapsed: boolean;
  h: number;
  open: boolean;
  w: number;
  x: number;
  y: number;
  zIndex: number;
}

const MAX_Z = 9;

const DEFAULT_PANELS: Record<PanelId, PanelState> = {
  'character': {
    bgOpacity: 0.95,
    collapsed: false,
    h: 320,
    open: true,
    w: 390,
    x: window.innerWidth - 400,
    y: 8,
    zIndex: 1,
  },
  'inventory': {
    bgOpacity: 0.95,
    collapsed: false,
    h: 200,
    open: true,
    w: 230,
    x: window.innerWidth - 240,
    y: 340,
    zIndex: 2,
  },
  'launcher': {
    bgOpacity: 0.9,
    collapsed: false,
    h: 100,
    open: true,
    w: 300,
    x: 8,
    y: 8,
    zIndex: 4,
  },
  'message-log': {
    bgOpacity: 0.85,
    collapsed: false,
    h: 220,
    open: true,
    w: 420,
    x: 8,
    y: window.innerHeight - 180,
    zIndex: 3,
  },
};

let nextZ = 5;

function clampAll(layout: Record<PanelId, PanelState>): Record<PanelId, PanelState> {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  for (const id of Object.keys(layout) as PanelId[]) {
    const p = layout[id];
    p.x = Math.max(0, Math.min(p.x, vw - 60));
    p.y = Math.max(0, Math.min(p.y, vh - HUD_STRIP_HEIGHT));
  }
  return layout;
}

export const panels = signal<Record<PanelId, PanelState>>(structuredClone(DEFAULT_PANELS));

export function updatePanel(id: PanelId, partial: Partial<PanelState>): void {
  const current = panels.value[id];
  if (!current)
    return;
  panels.value = { ...panels.value, [id]: { ...current, ...partial } };
}

/** Raise a panel's z-index; re-normalizes all z-indices when MAX_Z is exceeded. */
export function bringToFront(id: PanelId): void {
  if (nextZ > MAX_Z) {
    // Re-normalize: assign z 1..N based on current order
    const ids = (Object.keys(panels.value) as PanelId[])
      .sort((a, b) => panels.value[a].zIndex - panels.value[b].zIndex);
    const updated = { ...panels.value };
    ids.forEach((pid, i) => {
      updated[pid] = { ...updated[pid], zIndex: i + 1 };
    });
    nextZ = ids.length + 1;
    panels.value = updated;
  }
  updatePanel(id, { zIndex: nextZ++ });
}

export function togglePanel(id: PanelId): void {
  const current = panels.value[id];
  if (!current)
    return;
  const opening = !current.open;
  updatePanel(id, { open: opening });
  if (opening)
    bringToFront(id);
}

export function resetLayout(): void {
  nextZ = 4;
  panels.value = structuredClone(DEFAULT_PANELS);
}

/** Reposition all panels so their title bars remain within the viewport. */
export function clampPanelsToViewport(): void {
  panels.value = clampAll({ ...panels.value });
}

// Re-clamp on window resize (guarded for HMR safety)
let resizeListenerAttached = false;
export function initPanelManager(): void {
  if (resizeListenerAttached)
    return;
  resizeListenerAttached = true;
  window.addEventListener('resize', clampPanelsToViewport);
}
