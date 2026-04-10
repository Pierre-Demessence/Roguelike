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
| `roguelike-renderer` | `'ascii' \| 'tiles'` | Global | **Per-save** (with global default) |
| `roguelike-log-filters` | JSON array of `LogCategory` | Global | **Per-save** |
| `roguelike-log-view-mode` | `'compact' \| 'detailed'` | Global | **Per-save** |
| `roguelike-panel-layout` | JSON `Record<PanelId, PanelState>` | Global | **Per-save** |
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
| **Session settings** | Included in `SaveBlob` + single key: `roguelike-session` | renderer type, panel layout, log filters, log view mode | Restored from save |

**Session settings** live in a single `roguelike-session` key for the "active session" and are also serialized into each `SaveBlob` so loading a save restores them.

**Global preferences** live in a single `roguelike-preferences` key. Even though nothing uses this tier yet, the structure should exist so future settings (volume, keybindings, etc.) have a home.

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

- `loadSession(): SessionSettings` — read from `roguelike-session`
- `saveSession(s: SessionSettings): void` — write to `roguelike-session`
- `loadPreferences(): GlobalPreferences` — read from `roguelike-preferences`
- `savePreferences(p: GlobalPreferences): void` — write to `roguelike-preferences`
- `sessionToSaveBlob()` / `sessionFromSaveBlob()` — serialize/deserialize for saves
- Debounced auto-persist via effect (replaces current scattered effects)

### Migration

On first load after upgrade, if old keys exist (`roguelike-renderer`, `roguelike-log-filters`, etc.):
1. Read all old keys.
2. Compose a `SessionSettings` object.
3. Write to `roguelike-session`.
4. Delete old keys.

This is a one-time migration that runs in `loadSession()`.

## Subtasks

- [ ] Create `src/core/settings.ts` with `SessionSettings` and `GlobalPreferences` types, load/save functions, and migration logic
- [ ] Extend `SaveBlob` interface to include optional `session: SessionSettings`; bump `SAVE_VERSION` to 2
- [ ] Update `save-load.ts` `parseSaveBlob()` to handle v1 (no session) and v2 (with session) blobs
- [ ] Update `save-slots.ts` to serialize/deserialize session settings in save blobs
- [ ] Refactor `store.ts` to read/write via `settings.ts` instead of direct localStorage calls; remove `LOG_FILTERS_KEY`, `LOG_VIEW_MODE_KEY`, `RENDERER_PREF_KEY` exports
- [ ] Refactor `panel-manager.ts` to read/write via `settings.ts` instead of its own localStorage persistence
- [ ] Refactor `engine.ts` `setRenderer()` to write via `settings.ts`
- [ ] Update `Settings.tsx` if any wiring changes are needed
- [ ] When loading a save game, apply the restored `SessionSettings` to signals and panel state
- [ ] Write migration logic for old localStorage keys → new consolidated keys
- [ ] Verify build passes and test save/load round-trip (new save, load, verify session restored)
- [ ] Update docs (`features.md`, `save-load.md`, `codebase.md`) to reflect consolidated settings

## Out of Scope

- Adding new settings (volume, keybindings, font size) — this plan only builds the infrastructure.
- Keybinding system (separate plan exists).
- Settings UI redesign (the Settings screen stays functionally the same).

## Risks & Notes

- **Save version bump**: v1 saves remain loadable (the `session` field is optional). No data loss.
- **Panel layout debounce**: The current 500ms debounce in `panel-manager.ts` should move into `settings.ts` so all session persistence happens through one debounce timer.
- **Multiple signals**: `rendererType`, `logFilters`, `logViewMode`, and `panels` are all Preact signals. The settings module should be the single writer to localStorage, but signals remain the reactive source of truth for the UI.
