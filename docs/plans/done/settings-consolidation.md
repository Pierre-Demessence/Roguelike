# Settings Consolidation

## Problem Statement

Settings are scattered across independent localStorage keys with no unified structure.
This creates several issues:

1. **Key sprawl** — 4 separate preference keys (`roguelike-renderer`, `roguelike-log-filters`, `roguelike-log-view-mode`, `roguelike-panel-layout`) each occupying their own localStorage entry.
2. **No per-save settings** — Settings like panel layout, renderer type, and log filters feel like they belong with a save game (restoring a save should restore the UI you had), but they're currently global-only.
3. **No global-only category** — Future settings like volume or graphics quality would be truly global (never per-save), but there's no structure to distinguish them.
4. **Naming inconsistency** — Preference keys use hyphens (`roguelike-renderer`) while save keys use underscores (`roguelike_save_0`).
5. **No single source of truth** — Persistence logic is split across `store.ts`, `panel-manager.ts`, and `engine.ts`.

## Current State

| localStorage Key | Content | Current Scope | Ideal Scope |
|---|---|---|---|
| `roguelike-renderer` | `'ascii' \| 'tiles'` | Global | **Per-save** (game state) |
| `roguelike-log-filters` | JSON array of `LogCategory` | Global | **Per-save** (game state) |
| `roguelike-log-view-mode` | `'compact' \| 'detailed'` | Global | **Per-save** (game state) |
| `roguelike-panel-layout` | JSON `Record<PanelId, PanelState>` | Global | **Per-save** (game state) |
| `roguelike_save_meta` | Save slot metadata array | Save system | Save system (unchanged) |
| `roguelike_save_0..4` | Full game state blobs | Save system | Save system (extended) |

### Where persistence is scattered today

- **`store.ts`** — reads/writes `roguelike-renderer`, `roguelike-log-filters`, `roguelike-log-view-mode`
- **`panel-manager.ts`** — reads/writes `roguelike-panel-layout` (debounced effect)
- **`engine.ts`** — writes `roguelike-renderer` via `setRenderer()`

## Design

### Two settings tiers

| Tier | Stored in | Examples | Behavior on load-game |
|---|---|---|---|
| **Global preferences** | Single key: `roguelike-preferences` | (none yet — future: volume, font size, keybindings) | Unaffected |
| **Per-save settings** | Inside `SaveBlob` only (no separate localStorage key) | renderer type, panel layout, log filters, log view mode | Restored from save |

**Per-save settings** are pure game state — they exist only inside `SaveBlob` and in-memory signals while a game is active. They have **no dedicated localStorage key**. When the player saves, these are serialized into the blob. When they load, these are restored. On browser refresh without saving, per-save settings are lost — just like map/entity state. This is consistent and simple.

**Key UX rule:** per-save settings (renderer, panel layout, log filters, log view mode) are only accessible from the in-game Settings screen. The main menu Settings screen only shows global preferences. This avoids the question of "where do settings go when no save is loaded" entirely.

**Global preferences** live in a single `roguelike-preferences` key. Even though nothing uses this tier yet, the structure should exist so future settings (volume, keybindings, etc.) have a home.

### New-game defaults

When starting a new game, per-save settings use hardcoded defaults:

- `renderer`: `'tiles'`
- `logFilters`: all categories enabled
- `logViewMode`: `'detailed'`
- `panelLayout`: default layout (same as current initial state)

### Data shapes

```ts
interface SessionSettings {
  renderer: 'ascii' | 'tiles';
  logFilters: LogCategory[];
  logViewMode: 'compact' | 'detailed';
  panelLayout: Record<PanelId, PanelState>;
}

interface GlobalPreferences {
  // Empty for now — reserved for future global settings
  // e.g. volume: number; fontScale: number;
}
```

### SaveBlob extension

```ts
interface SaveBlob {
  version: number;          // bump to 2
  savedAt: string;
  engine: SavedEngineData;
  world: SavedWorldData;
  map: SavedMapData;
  log: SavedLogData;
  session?: SessionSettings; // NEW — optional for backward compat
}
```

When loading a v1 save (no `session` field), current active session settings are kept as-is (graceful fallback).

### Centralized settings module

A new `src/core/settings.ts` module owns all read/write logic:

- `defaultSessionSettings(): SessionSettings` — returns hardcoded defaults for new games
- `loadPreferences(): GlobalPreferences` — read from `roguelike-preferences`
- `savePreferences(p: GlobalPreferences): void` — write to `roguelike-preferences`
- `collectSessionSettings(): SessionSettings` — snapshot current signal values into a `SessionSettings` object (for serialization into `SaveBlob`)
- `applySessionSettings(s: SessionSettings): void` — push a loaded `SessionSettings` into the active signals/panel state

No debounced localStorage persistence for per-save settings — they only persist when the player explicitly saves.

### Migration

On first load after upgrade, old per-save localStorage keys (`roguelike-renderer`, `roguelike-log-filters`, `roguelike-log-view-mode`, `roguelike-panel-layout`) are simply deleted — their values are no longer needed outside of saves.

The migration runs once at app startup. Existing v1 saves remain loadable (the `session` field is optional); they just won't restore per-save settings (hardcoded defaults are used instead).

## Subtasks

- [x] Create `src/persistence/settings.ts` with `SessionSettings` and `GlobalPreferences` types, `defaultSessionSettings()`, `collectSessionSettings()`, `applySessionSettings()`, and global prefs load/save
- [x] Extend `SaveBlob` interface to include optional `session: SessionSettings`; bump `SAVE_VERSION` to 2
- [x] Update `save-load.ts` `parseSaveBlob()` to handle v1 (no session) and v2 (with session) blobs
- [x] Update save logic to call `collectSessionSettings()` when building the save blob
- [x] Update load logic to call `applySessionSettings()` when restoring a save (fall back to defaults for v1 blobs)
- [x] Refactor `store.ts` — remove localStorage reads/writes for `RENDERER_PREF_KEY`, `LOG_FILTERS_KEY`, `LOG_VIEW_MODE_KEY`; signals initialize from hardcoded defaults
- [x] Refactor `panel-manager.ts` — remove its localStorage persistence; panels initialize from default layout
- [x] Refactor `engine.ts` `setRenderer()` — remove direct localStorage write
- [x] Make `Settings.tsx` context-aware: show per-save settings only when in-game, show global preferences when on main menu
- [x] Add migration at app startup: delete old localStorage keys (`roguelike-renderer`, `roguelike-log-filters`, `roguelike-log-view-mode`, `roguelike-panel-layout`)
- [x] Verify build passes and test save/load round-trip (new save, load, verify session restored)
- [x] Update docs (`features.md`, `save-load.md`, `codebase.md`) to reflect consolidated settings

## Out of Scope

- Adding new settings (volume, keybindings, font size) — this plan only builds the infrastructure.
- Keybinding system (separate plan exists).
- Major Settings UI redesign — the screen stays functionally the same, but gains context-awareness (in-game vs main menu sections).

## Risks & Notes

- **Save version bump**: v1 saves remain loadable (the `session` field is optional). No data loss — they just use hardcoded defaults for per-save settings.
- **No auto-persist for per-save settings**: Unlike the current approach (debounced localStorage writes), per-save settings only persist on explicit save. Unsaved changes are lost on refresh — consistent with all other game state.
- **Multiple signals**: `rendererType`, `logFilters`, `logViewMode`, and `panels` remain Preact signals as the reactive source of truth. `collectSessionSettings()` snapshots them for saves; `applySessionSettings()` pushes loaded values back into them.
- **Context-aware Settings screen**: The Settings screen conditionally renders per-save sections only when a game session is active. On the main menu, only global preferences are shown (currently empty — placeholder for future settings).
