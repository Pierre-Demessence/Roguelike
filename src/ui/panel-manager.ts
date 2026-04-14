import { signal } from '@preact/signals';

import { HUD_STRIP_HEIGHT } from '@/ui/snap';

export type PanelId = 'character' | 'inspect' | 'inventory' | 'message-log' | 'minimap' | 'launcher';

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

// Must match .hud-strip { z-index } in style.css
const HUD_STRIP_Z = 5;
const OFFSET = 0;

const DEFAULT_PANELS: Record<PanelId, PanelState> = {
  'character': {
    bgOpacity: 0.95,
    collapsed: false,
    h: 360,
    open: true,
    w: 400,
    x: window.innerWidth - 400 - OFFSET,
    y: window.innerHeight - 360 - 200 - HUD_STRIP_HEIGHT - OFFSET,
    zIndex: 1,
  },
  'inspect': {
    bgOpacity: 0.95,
    collapsed: false,
    h: 360,
    open: false,
    w: 400,
    x: Math.floor((window.innerWidth - 400) / 2),
    y: Math.floor((window.innerHeight - 360) / 2),
    zIndex: 1,
  },
  'inventory': {
    bgOpacity: 0.95,
    collapsed: false,
    h: 200,
    open: true,
    w: 400,
    x: window.innerWidth - 400 - OFFSET,
    y: window.innerHeight - 200 - HUD_STRIP_HEIGHT - OFFSET,
    zIndex: 2,
  },
  'launcher': {
    bgOpacity: 0.9,
    collapsed: false,
    h: 100,
    open: true,
    w: 300,
    x: OFFSET,
    y: OFFSET,
    zIndex: 4,
  },
  'message-log': {
    bgOpacity: 0.85,
    collapsed: false,
    h: 250,
    open: true,
    w: 500,
    x: OFFSET,
    y: window.innerHeight - 250 - HUD_STRIP_HEIGHT - OFFSET,
    zIndex: 3,
  },
  'minimap': {
    bgOpacity: 0.9,
    collapsed: false,
    h: 300,
    open: true,
    w: 300,
    x: window.innerWidth - 300 - OFFSET,
    y: OFFSET,
    zIndex: 4,
  },
};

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

/** Raise a panel above the HUD strip; all other panels stay below it. */
export function bringToFront(id: PanelId): void {
  const sorted = (Object.keys(panels.value) as PanelId[])
    .sort((a, b) => panels.value[a].zIndex - panels.value[b].zIndex);
  const updated = { ...panels.value };
  let z = 1;
  for (const pid of sorted) {
    if (pid === id) {
      updated[pid] = { ...updated[pid], zIndex: HUD_STRIP_Z + 1 };
    }
    else {
      updated[pid] = { ...updated[pid], zIndex: z++ };
    }
  }
  panels.value = updated;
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
  panels.value = structuredClone(DEFAULT_PANELS);
}

export function resetDefaults(): Record<PanelId, PanelState> {
  return structuredClone(DEFAULT_PANELS);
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
