import type { Vision } from '@/components';

import { signal } from '@preact/signals';

/** True only in dev builds. Lets `import.meta.env.DEV`-gated code tree-shake out of production. */
export const DEV_MODE = import.meta.env.DEV;

/**
 * Session-only render-toggles surfaced by the DevTools panel. Never
 * persisted; never read by game logic — only the renderer consults
 * these so AI / FOV / spawn rules continue to use the real player
 * Vision component.
 */
export const devToggles = {
  disableFov: signal(false),
  godMode: signal(false),
  showAllEntities: signal(false),
};

function visibleAt(vision: Vision | undefined, x: number, y: number): boolean {
  if (!vision)
    return false;
  if (x < 0 || y < 0 || x >= vision.width || y >= vision.height)
    return false;
  return vision.visible[y * vision.width + x] !== 0;
}

function exploredAt(vision: Vision | undefined, x: number, y: number): boolean {
  if (!vision)
    return false;
  if (x < 0 || y < 0 || x >= vision.width || y >= vision.height)
    return false;
  return vision.explored[y * vision.width + x] !== 0;
}

/**
 * Should this tile render as currently-visible (full color, no fog overlay)?
 * Mirrors the player's Vision unless Disable FOV is on.
 */
export function isTileVisibleForRender(vision: Vision | undefined, x: number, y: number): boolean {
  return devToggles.disableFov.value || visibleAt(vision, x, y);
}

/**
 * Should this tile render at all (it's been seen at least once)?
 * Mirrors the player's Vision unless Disable FOV is on.
 */
export function isTileExploredForRender(vision: Vision | undefined, x: number, y: number): boolean {
  return devToggles.disableFov.value || exploredAt(vision, x, y);
}

/**
 * Should entities on this tile render as if the tile were currently visible?
 * True when Disable FOV is on, when Show All Entities is on, or when the tile
 * is genuinely visible. Falsy results fall back to the renderer's normal
 * memory-mode logic (only stationary entities, dimmed alpha).
 */
export function isEntityTileVisibleForRender(vision: Vision | undefined, x: number, y: number): boolean {
  return devToggles.disableFov.value || devToggles.showAllEntities.value || visibleAt(vision, x, y);
}
