# Permadeath & Save Modes

> Implements two distinct save-game modes: **Permadeath** (single auto-save,
> deleted on death) and **Adventurer** (multi-slot free saving with reload).
> Only Permadeath is active for now; the system is designed so Adventurer mode
> can be enabled later via a mode toggle.

## Overview

Traditional roguelikes delete saves on death. The current system keeps all save
data intact regardless of outcome, allowing unlimited reloading. This plan
introduces a `SaveMode` discriminator that governs save slot availability,
auto-save behavior, and post-death cleanup.

### Naming

| Mode | Description |
|------|-------------|
| `permadeath` | One auto-save slot. Save-on-quit, auto-save on milestones. Loading consumes the save (deleted after load). Death deletes the save. No manual save slots. |
| `adventure` | Current behavior — auto-save slot + 4 manual slots, free reload. |

> *"Adventure"* was chosen over "Adventurer" or "FreeSave" because it's shorter,
> noun-form, and echoes the genre convention (adventure mode vs. roguelike mode).

## Requirements (EARS)

### Save Modes

| # | Requirement |
|---|-------------|
| R1 | THE SYSTEM SHALL support two save modes: `permadeath` and `adventure`. |
| R2 | WHEN the save mode is `permadeath`, THE SYSTEM SHALL restrict saves to a single auto-save slot (slot 0). Manual save slots SHALL NOT be available. |
| R3 | WHEN the save mode is `permadeath`, THE SYSTEM SHALL delete the save slot when the player dies. |
| R4 | WHEN the save mode is `permadeath`, THE SYSTEM SHALL keep the save after loading and let the next auto-save naturally overwrite it. No consume-on-load. |
| R5 | WHEN the save mode is `adventure`, THE SYSTEM SHALL behave as today: auto-save slot + manual slots 1–4, free reload without deletion. |
| R6 | THE SYSTEM SHALL store the active save mode inside the `SaveBlob` so loaded games restore under the correct mode. |
| R7 | THE SYSTEM SHALL expose a `saveMode` signal so UI components can query which mode is active and conditionally show/hide save slots and actions. |
| R8 | THE SYSTEM SHALL default to `permadeath` mode for new games. |
| R9 | WHEN the save mode is `permadeath`, THE SYSTEM SHALL NOT expose "Save Game" (manual save) in menus — only auto-save operates. |

## Current Architecture

```
save-slots.ts
  ├── SAVE_SLOT_COUNT = 5  (slot 0 = auto, 1–4 = manual)
  ├── saveToSlot(index, engine)
  ├── loadFromSlot(index, engine)
  ├── deleteSlot(index)
  └── listSlots() → SaveSlotSummary[]

game.ts
  ├── tryAutoSave()           → saveToSlot(0, this)
  ├── saveToSlot(index)       → manual save (rejects slot 0)
  ├── death detection          → sets state='dead', pushes death-screen
  ├── quitToMenu()            → tryAutoSave(), then reset
  └── getActions()            → exposes onSaveToSlot, onDeleteSaveSlot, onLoadFromSlot
```

### What Changes

```
New: src/persistence/save-mode.ts
  ├── SaveMode = 'permadeath' | 'adventure'
  ├── saveModeSignal            (Preact signal)
  ├── getEffectiveSlotCount()   → 1 for permadeath, 5 for adventure
  ├── canManualSave()           → false for permadeath
  └── DEFAULT_SAVE_MODE = 'permadeath'

Modified: src/persistence/save-load.ts
  └── SaveBlob.mode: SaveMode   (added field, default 'adventure' for missing)

Modified: src/persistence/save-slots.ts
  ├── listSlots()               → filters by mode (1 slot for permadeath)
  └── saveToSlot()              → reject manual slots in permadeath

Modified: src/game/game.ts
  ├── startNewGame()            → sets saveModeSignal to DEFAULT_SAVE_MODE
  ├── loadFromState()           → reads blob.mode, sets saveModeSignal
  ├── death handler             → if permadeath, deleteSlot(0) on death
  ├── saveToSlot()              → if permadeath, block manual saves
  └── getActions()              → conditionally hides manual save actions
```

## Design

### `SaveMode` type & signal

```ts
// src/persistence/save-mode.ts
export type SaveMode = 'permadeath' | 'adventure';
export const DEFAULT_SAVE_MODE: SaveMode = 'permadeath';
export const saveModeSignal = signal<SaveMode>(DEFAULT_SAVE_MODE);

export function canManualSave(mode: SaveMode): boolean {
  return mode === 'adventure';
}

export function getEffectiveSlotCount(mode: SaveMode): number {
  return mode === 'permadeath' ? 1 : SAVE_SLOT_COUNT;
}
```

### SaveBlob changes

Add `mode: SaveMode` to `SaveBlob`. Old saves (version 0) won't have this
field — treat missing `mode` as `'adventure'` so existing saves remain fully
functional and aren't unexpectedly deleted.

### Permadeath: no consume-on-load

Loading in permadeath does **not** delete the save. The save remains on disk
and is naturally overwritten by the next auto-save (which fires on enemy death,
item pickup, level descent, or the 60s timer). This means:

- If the game crashes right after load, the save is still there — zero data loss.
- Alt-F4 scumming is theoretically possible but the window is at most ~1 turn.
  This is acceptable for a solo game — fighting players who want to cheat is
  an endless and unnecessary struggle.

### Death cleanup (permadeath)

In the death detection block of `game.ts`:

```ts
if (this.world.dead.has(this.playerId)) {
  // ... existing death handling ...
  if (saveModeSignal.value === 'permadeath') {
    deleteSlot(AUTO_SAVE_SLOT);
  }
}
```

### Auto-save behavior

Auto-save continues to work identically in both modes — it always targets
slot 0. The difference is that in permadeath, that's the *only* slot, and it
gets deleted on death or consumed on load.

### UI impact (deferred)

The mode selection UI is out of scope. For now, `DEFAULT_SAVE_MODE` hardcodes
`'permadeath'`. When Adventure mode UI is added later:

- The save/load screen reads `saveModeSignal` to show/hide manual slots.
- The pause menu reads `canManualSave()` to show/hide "Save Game".
- The "Continue" button on the main menu works identically (loads most recent).

### Migration strategy

Since `SAVE_VERSION` is currently `0` (dev mode), no formal migration is
required yet. When `SAVE_VERSION` is bumped to `1`, the `0→1` migration
should add `mode: 'adventure'` to existing blobs. For now, `parseSaveBlob`
can default a missing `mode` to `'adventure'`.

## Tasks

- [ ] **T1** — Create `src/persistence/save-mode.ts` with `SaveMode` type, signal, and helpers.
- [ ] **T2** — Add `mode: SaveMode` to `SaveBlob` interface; default missing `mode` to `'adventure'` in `parseSaveBlob()`.
- [ ] **T3** — Update `save-slots.ts`: `listSlots()` respects mode, `saveToSlot()` rejects manual slots in permadeath.
- [ ] **T4** — Update `game.ts`: set `saveModeSignal` on new game / load, delete save on death in permadeath, gate manual save behind mode check.
- [ ] **T5** — Update `getActions()` / UI-facing API so `canManualSave` is mode-aware and surfaces in `EngineActions`.
- [ ] **T6** — Write unit tests: permadeath death-deletes, permadeath blocks manual save, adventure mode unchanged.
- [ ] **T7** — Update `docs/technical/save-load.md` and `docs/technical/features.md` to document both modes.
- [ ] **T8** — Update `src/persistence/index.ts` barrel to export new types and helpers.

## Edge Cases

| Scenario | Expected behavior |
|----------|-------------------|
| Permadeath: browser crashes mid-game | Auto-save still exists. Player can resume. |
| Permadeath: player quits to menu | Auto-save written on quit. Next "Continue" loads it. Save stays until next auto-save overwrites. |
| Permadeath: load fails (corrupted blob) | Error surfaced to player. |
| Permadeath: player dies, then clicks "Continue" on menu | No save exists (deleted on death). "Continue" is disabled. |
| Permadeath: game crashes 1 frame after load | Save still on disk (no consume-on-load). Player can re-load. |
| Adventure: existing saves loaded after feature ships | `mode` defaults to `'adventure'`, no behavioral change. |
| Mode stored in blob | Loading an adventure save always uses adventure rules, even if default changed. |
