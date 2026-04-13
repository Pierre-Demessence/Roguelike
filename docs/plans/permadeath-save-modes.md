# Permadeath & Save Modes

> **Depends on:** [Character-Based Saves](character-based-saves.md) (must be
> implemented first — this plan layers behavioral rules on top of the
> per-character slot infrastructure).

> Adds two save modes: **Permadeath** (auto-save only, deleted on death) and
> **Adventure** (auto-save + manual save, free reload). Only Permadeath is
> active for now; the system is designed so Adventure mode can be enabled
> later via a mode toggle.

## Overview

The character-based saves plan provides per-character slots (1 auto + 1
manual). This plan adds a `SaveMode` discriminator to each character that
controls which slots are available and what happens on death.

### Naming

| Mode | Description |
|------|-------------|
| `permadeath` | Auto-save slot only. No manual save. Pause menu shows "Save and Quit" only. Death deletes the character's save and removes the character from the registry. |
| `adventure` | Auto-save + manual save. Pause menu shows "Save Game" and "Save and Quit". Death does not delete saves — player can reload freely. |

> *"Adventure"* was chosen over "Adventurer" or "FreeSave" because it's
> shorter, noun-form, and echoes the genre convention.

## Requirements (EARS)

| # | Requirement |
|---|-------------|
| R1 | THE SYSTEM SHALL support two save modes: `permadeath` and `adventure`. |
| R2 | THE SYSTEM SHALL store the save mode on the `CharacterRecord` (from character-based saves). |
| R3 | WHEN the save mode is `permadeath`, THE SYSTEM SHALL restrict the character to a single auto-save slot. The manual slot SHALL NOT be available. |
| R4 | WHEN the save mode is `permadeath`, THE SYSTEM SHALL delete all of the character's save data when the player dies. |
| R5 | WHEN the save mode is `permadeath`, THE SYSTEM SHALL keep the save after loading (no consume-on-load). The next auto-save naturally overwrites it. |
| R6 | WHEN the save mode is `permadeath`, THE SYSTEM SHALL hide "Save Game" in the pause menu. Only "Save and Quit" is available. |
| R7 | WHEN the save mode is `adventure`, THE SYSTEM SHALL allow both auto-save and manual save. Death does not delete saves. |
| R8 | THE SYSTEM SHALL store the save mode inside the `SaveBlob` so loaded games restore under the correct mode. |
| R9 | THE SYSTEM SHALL expose a `saveMode` signal so UI components can react to the active mode. |
| R10 | THE SYSTEM SHALL default to `permadeath` mode for new games. |
| R11 | WHEN the save mode is `permadeath`, the load screen SHALL show a `[Permadeath]` badge on the character's save entry. |

## Assumed Architecture (from Character-Based Saves)

```
character-registry.ts
  ├── CharacterRecord { id, name, createdAt }
  ├── SLOTS_PER_CHARACTER = 2  (0 = auto, 1 = manual)
  └── createCharacter(), deleteCharacter(id), ...

save-slots.ts
  ├── listSlots(characterId)           → 2 slots for this character
  ├── saveToSlot(characterId, index)
  ├── loadFromSlot(characterId, index)
  └── deleteSlot(characterId, index)

game.ts
  ├── currentCharacterId
  └── getActions() → per-character save/load/delete
```

### What Changes

```
New: src/persistence/save-mode.ts
  ├── SaveMode = 'permadeath' | 'adventure'
  ├── DEFAULT_SAVE_MODE = 'permadeath'
  ├── saveModeSignal            (Preact signal)
  └── canManualSave(mode)       → false for permadeath

Modified: src/persistence/character-registry.ts
  └── CharacterRecord.mode: SaveMode   (added field)

Modified: src/persistence/save-load.ts
  └── SaveBlob.mode: SaveMode   (added field, default 'adventure' for missing)

Modified: src/persistence/save-slots.ts
  ├── listSlots(characterId)    → returns only auto slot when permadeath
  └── saveToSlot()              → rejects manual slot index in permadeath

Modified: src/game/game.ts
  ├── startNewGame()            → sets mode on character + saveModeSignal
  ├── loadFromState()           → reads mode from blob, sets saveModeSignal
  ├── death handler             → if permadeath, deletes character's saves
  └── saveToSlot()              → if permadeath, block manual saves

Modified: src/ui/screens/PauseMenu.tsx
  └── Reads saveModeSignal: hides "Save Game" button in permadeath

Modified: src/ui/screens/LoadScreen.tsx
  └── Shows [Permadeath] / [Adventure] badge per entry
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
```

### CharacterRecord changes

The `CharacterRecord` from the character-based saves plan gains a `mode` field:

```ts
interface CharacterRecord {
  id: string;
  name: string;
  mode: SaveMode;     // ← new
  createdAt: string;
}
```

`createCharacter()` accepts a `mode` parameter (defaults to `DEFAULT_SAVE_MODE`).

### SaveBlob changes

Add `mode: SaveMode` to `SaveBlob`. Missing `mode` defaults to `'adventure'`
for backward compatibility (existing saves should never be unexpectedly deleted).

### Permadeath: no consume-on-load

Loading in permadeath does **not** delete the save. The save remains on disk
and is naturally overwritten by the next auto-save. This means:

- Game crash after load → save still there, zero data loss.
- Alt-F4 scumming window is at most ~1 turn (acceptable for a solo game).

### Death cleanup (permadeath)

In the death handler of `game.ts`, after setting `state = 'dead'`:

```ts
if (saveModeSignal.value === 'permadeath') {
  deleteCharacterSaves(this.currentCharacterId);
}
```

This deletes the character's auto-save slot. The character record stays in
the registry (for death screen stats, leaderboard potential) but its saves
are gone. On the main menu, "Continue" won't find any saves for this character.

### Pause menu behavior

```tsx
// PauseMenu.tsx
const mode = saveModeSignal.value;

{mode === 'adventure' && (
  <button onClick={() => pushScreen('save-screen')}>Save Game</button>
)}
<button onClick={onQuit}>Save and Quit</button>
```

In permadeath, the only option is "Save and Quit" (which auto-saves and
returns to menu). In adventure, "Save Game" opens the save screen where
the player can write to their manual slot.

### Migration strategy

Since `SAVE_VERSION` is `0` (dev mode), no formal migration needed. Missing
`mode` in `parseSaveBlob` defaults to `'adventure'`. When `SAVE_VERSION`
bumps to `1`, register a migration that adds `mode: 'adventure'` explicitly.

## Tasks

- [ ] **T1** — Create `src/persistence/save-mode.ts` with `SaveMode` type, signal, `canManualSave()`, and `DEFAULT_SAVE_MODE`.
- [ ] **T2** — Add `mode: SaveMode` to `CharacterRecord`; update `createCharacter()` to accept mode.
- [ ] **T3** — Add `mode: SaveMode` to `SaveBlob`; default missing `mode` to `'adventure'` in `parseSaveBlob()`.
- [ ] **T4** — Update `save-slots.ts`: `listSlots()` filters by mode, `saveToSlot()` rejects manual slots in permadeath.
- [ ] **T5** — Update `game.ts`: set `saveModeSignal` on new game / load, delete saves on death in permadeath, gate manual save.
- [ ] **T6** — Update `PauseMenu.tsx`: hide "Save Game" button when `saveModeSignal` is `permadeath`.
- [ ] **T7** — Update `LoadScreen.tsx`: show mode badge per save entry.
- [ ] **T8** — Write unit tests: permadeath death-deletes, permadeath blocks manual save, adventure mode unchanged, mode signal updates on load.
- [ ] **T9** — Update `src/persistence/index.ts` barrel to export new types and helpers.
- [ ] **T10** — Update `docs/technical/save-load.md` and `docs/technical/features.md` to document both modes.

## Edge Cases

| Scenario | Expected behavior |
|----------|-------------------|
| Permadeath: browser crashes mid-game | Auto-save still exists. Player can resume. |
| Permadeath: player quits to menu | Auto-save written on quit. "Continue" loads it. |
| Permadeath: game crashes right after load | Save still on disk (no consume-on-load). Player can re-load. |
| Permadeath: player dies | Save deleted. "Continue" won't find this character. Death screen shows stats. |
| Permadeath: player tries to manually save | Blocked — save screen not accessible, `saveToSlot()` rejects index 1. |
| Adventure: player dies | Saves intact. Player can reload from auto or manual save. |
| Legacy save loaded (no `mode` field) | Defaults to `adventure` — no accidental deletion. |
| Mode stored in blob | Loading always uses the blob's mode, not the global default. |
