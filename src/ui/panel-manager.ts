import { signal, effect } from '@preact/signals';

export type PanelId = 'character' | 'inventory' | 'message-log' | 'launcher';

export interface PanelState {
  x: number;
  y: number;
  w: number;
  h: number;
  open: boolean;
  collapsed: boolean;
  zIndex: number;
  bgOpacity: number;
}

const STORAGE_KEY = 'roguelike-panel-layout';
const MAX_Z = 9;
const DEBOUNCE_MS = 500;

const DEFAULT_PANELS: Record<PanelId, PanelState> = {
  character: {
    x: window.innerWidth - 400, y: 8,
    w: 390, h: 320,
    open: true, collapsed: false, zIndex: 1, bgOpacity: 0.95,
  },
  inventory: {
    x: window.innerWidth - 240, y: 340,
    w: 230, h: 200,
    open: true, collapsed: false, zIndex: 2, bgOpacity: 0.95,
  },
  'message-log': {
    x: 8, y: window.innerHeight - 180,
    w: 420, h: 220,
    open: true, collapsed: false, zIndex: 3, bgOpacity: 0.85,
  },
  launcher: {
    x: 8, y: 8,
    w: 300, h: 100,
    open: true, collapsed: false, zIndex: 4, bgOpacity: 0.9,
  },
};

let nextZ = 5;

function loadLayout(): Record<PanelId, PanelState> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_PANELS);
    const parsed = JSON.parse(raw) as Record<string, PanelState>;
    // Migrate old 'status' key → 'character'
    if (parsed['status'] && !parsed['character']) {
      parsed['character'] = parsed['status'];
    }
    delete parsed['status'];
    const result = structuredClone(DEFAULT_PANELS);
    let maxZ = 0;
    for (const id of Object.keys(result) as PanelId[]) {
      if (parsed[id]) {
        result[id] = { ...result[id], ...parsed[id] };
        if (result[id].zIndex > maxZ) maxZ = result[id].zIndex;
      }
    }
    nextZ = maxZ + 1;
    return clampAll(result);
  } catch {
    return structuredClone(DEFAULT_PANELS);
  }
}

function clampAll(layout: Record<PanelId, PanelState>): Record<PanelId, PanelState> {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  for (const id of Object.keys(layout) as PanelId[]) {
    const p = layout[id];
    // Title bar (≈28px) must stay within viewport
    p.x = Math.max(0, Math.min(p.x, vw - 60));
    p.y = Math.max(0, Math.min(p.y, vh - 28));
  }
  return layout;
}

export const panels = signal<Record<PanelId, PanelState>>(loadLayout());

export function updatePanel(id: PanelId, partial: Partial<PanelState>): void {
  const current = panels.value[id];
  if (!current) return;
  panels.value = { ...panels.value, [id]: { ...current, ...partial } };
}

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
  if (!current) return;
  const opening = !current.open;
  updatePanel(id, { open: opening });
  if (opening) bringToFront(id);
}

export function resetLayout(): void {
  nextZ = 4;
  panels.value = structuredClone(DEFAULT_PANELS);
}

export function clampPanelsToViewport(): void {
  panels.value = clampAll({ ...panels.value });
}

// Debounced persistence
let saveTimer: ReturnType<typeof setTimeout> | null = null;

function saveLayout(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(panels.value));
  } catch (e) {
    if (e instanceof DOMException && e.name === 'QuotaExceededError') {
      console.warn('Panel layout: localStorage quota exceeded; layout will not persist.');
    }
  }
}

effect(() => {
  const _layout = panels.value;
  void _layout;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(saveLayout, DEBOUNCE_MS);
});

// Re-clamp on window resize (guarded for HMR safety)
let resizeListenerAttached = false;
export function initPanelManager(): void {
  if (resizeListenerAttached) return;
  resizeListenerAttached = true;
  window.addEventListener('resize', clampPanelsToViewport);
}
