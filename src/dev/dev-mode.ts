import type { Tile } from '@/types/tile';

import { signal } from '@preact/signals';

/** True only in dev builds. Lets `import.meta.env.DEV`-gated code tree-shake out of production. */
export const DEV_MODE = import.meta.env.DEV;

/**
 * Session-only render-toggles surfaced by the DevTools panel. Never
 * persisted; never read by game logic — only the renderer consults
 * these so AI / FOV / spawn rules continue to use the real
 * `tile.visible` / `tile.explored` flags.
 */
export const devToggles = {
  disableFov: signal(false),
  godMode: signal(false),
  showAllEntities: signal(false),
};

/**
 * Should this tile render as currently-visible (full color, no fog overlay)?
 * Mirrors `tile.visible` unless Disable FOV is on.
 */
export function isTileVisibleForRender(tile: Tile): boolean {
  return devToggles.disableFov.value || tile.visible;
}

/**
 * Should this tile render at all (it's been seen at least once)?
 * Mirrors `tile.explored` unless Disable FOV is on.
 */
export function isTileExploredForRender(tile: Tile): boolean {
  return devToggles.disableFov.value || tile.explored;
}

/**
 * Should entities on this tile render as if the tile were currently visible?
 * True when Disable FOV is on, when Show All Entities is on, or when the tile
 * is genuinely visible. Falsy results fall back to the renderer's normal
 * memory-mode logic (only stationary entities, dimmed alpha).
 */
export function isEntityTileVisibleForRender(tile: Tile): boolean {
  return devToggles.disableFov.value || devToggles.showAllEntities.value || tile.visible;
}
