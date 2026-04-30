import { signal } from '@preact/signals';

import { HUD_STRIP_HEIGHT } from '@/ui/snap';

export type StaticPanelId = 'character' | 'devtools' | 'encyclopedia' | 'inventory' | 'message-log' | 'minimap' | 'launcher' | 'power-budget';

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

const STATIC_IDS = new Set<string>(['character', 'devtools', 'encyclopedia', 'inventory', 'message-log', 'minimap', 'launcher', 'power-budget']);

export function isStaticPanel(id: string): id is StaticPanelId {
  return STATIC_IDS.has(id);
}

export function inspectPanelId(entityId: number): string {
  return `inspect:${entityId}`;
}

export function parseInspectId(id: string): number | null {
  if (!id.startsWith('inspect:'))
    return null;
  const n = Number(id.slice(8));
  return Number.isFinite(n) ? n : null;
}

export function itemPanelId(entityId: number): string {
  return `item:${entityId}`;
}

export function parseItemId(id: string): number | null {
  if (!id.startsWith('item:'))
    return null;
  const n = Number(id.slice(5));
  return Number.isFinite(n) ? n : null;
}

const OFFSET = 0;

const DEFAULT_PANELS: Record<StaticPanelId, PanelState> = {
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
  'devtools': {
    bgOpacity: 0.95,
    collapsed: false,
    h: 380,
    open: false,
    w: 320,
    x: Math.max(OFFSET, Math.floor((window.innerWidth - 320) / 2) - 200),
    y: Math.max(OFFSET, Math.floor((window.innerHeight - 380) / 2)),
    zIndex: 7,
  },
  'encyclopedia': {
    bgOpacity: 0.95,
    collapsed: false,
    h: 500,
    open: false,
    w: 550,
    x: Math.floor((window.innerWidth - 550) / 2),
    y: Math.floor((window.innerHeight - 500) / 2),
    zIndex: 5,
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
  'power-budget': {
    bgOpacity: 0.92,
    collapsed: false,
    h: 360,
    open: false,
    w: 320,
    x: Math.max(OFFSET, Math.floor((window.innerWidth - 320) / 2)),
    y: Math.max(OFFSET, Math.floor((window.innerHeight - 360) / 2)),
    zIndex: 6,
  },
};

function clampAll(layout: Record<string, PanelState>): Record<string, PanelState> {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  for (const id of Object.keys(layout)) {
    const p = layout[id];
    p.x = Math.max(0, Math.min(p.x, vw - 60));
    p.y = Math.max(0, Math.min(p.y, vh - HUD_STRIP_HEIGHT));
  }
  return layout;
}

export const panels = signal<Record<string, PanelState>>(structuredClone(DEFAULT_PANELS));

export function updatePanel(id: string, partial: Partial<PanelState>): void {
  const current = panels.value[id];
  if (!current)
    return;
  panels.value = { ...panels.value, [id]: { ...current, ...partial } };
}

/** Raise a panel above the HUD strip; all other panels stay below it. */
export function bringToFront(id: string): void {
  const sorted = Object.keys(panels.value)
    .sort((a, b) => panels.value[a].zIndex - panels.value[b].zIndex);
  const updated = { ...panels.value };
  let z = 1;
  for (const pid of sorted) {
    if (pid === id) {
      updated[pid] = { ...updated[pid], zIndex: sorted.length };
    }
    else {
      updated[pid] = { ...updated[pid], zIndex: z++ };
    }
  }
  panels.value = updated;
}

export function togglePanel(id: string): void {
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

export function resetDefaults(): Record<string, PanelState> {
  return structuredClone(DEFAULT_PANELS);
}

/** Create (or re-open) a dynamic panel with given defaults. */
export function openDynamicPanel(id: string, defaults: Partial<PanelState>): void {
  const existing = panels.value[id];
  if (existing) {
    updatePanel(id, { open: true });
  }
  else {
    const base: PanelState = {
      bgOpacity: 0.95,
      collapsed: false,
      h: 360,
      open: true,
      w: 350,
      x: Math.floor((window.innerWidth - 350) / 2),
      y: Math.floor((window.innerHeight - 360) / 2),
      zIndex: 1,
      ...defaults,
    };
    panels.value = { ...panels.value, [id]: base };
  }
  bringToFront(id);
}

/** Remove a dynamic panel from the panel map entirely. */
export function closeDynamicPanel(id: string): void {
  if (isStaticPanel(id))
    return;
  const { [id]: _, ...rest } = panels.value;
  panels.value = rest;
}

/** Remove all non-static (ephemeral) panels. */
export function closeAllDynamic(): void {
  const kept: Record<string, PanelState> = {};
  for (const [id, state] of Object.entries(panels.value)) {
    if (isStaticPanel(id))
      kept[id] = state;
  }
  panels.value = kept;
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
