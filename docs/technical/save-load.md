# Save and Load

## Overview

- Save data is stored in `localStorage` as versioned JSON blobs.
- Each character has its own isolated save slots: slot `0` (auto-save) and slot `1` (manual save).
- A character registry tracks all created characters and their metadata.
- Characters are auto-named from a built-in fantasy name list on creation.
- Each character has a **save mode** (`permadeath` or `adventure`) that governs slot availability and death behavior.

## Save Modes

| Mode | Slots | Manual Save | Death Behavior |
|------|-------|-------------|----------------|
| `permadeath` | Auto-save only (slot 0) | Blocked | Character record and all saves deleted |
| `adventure` | Auto-save (slot 0) + manual (slot 1) | Allowed | Saves preserved, player can reload freely |

- New games default to **permadeath** mode.
- The mode is stored on both `CharacterRecord.mode` and `SaveBlob.mode`.
- Legacy records/blobs without a `mode` field default to `adventure` (safe — no accidental deletion).
- The `saveMode` signal (`src/persistence/save-mode.ts`) is set on new game and on load so UI components react to the active mode.
- In permadeath, the pause menu hides "Save Game" and shows "Quit to Menu" (auto-save still occurs on quit).
- The load screen shows a `[Permadeath]` or `[Adventure]` badge per save entry.

## Character System

- Characters are tracked in a registry stored at `roguelike_characters` in localStorage.
- Each character has a UUID, auto-generated name, and creation timestamp.
- Maximum 10 characters. Delete a character to make room for new ones.
- Deleting a character cascade-deletes all its save slots and metadata.

### Storage Keys

```
roguelike_characters           → CharacterRecord[]
roguelike_save_{charId}_0      → auto-save blob
roguelike_save_{charId}_1      → manual save blob
roguelike_meta_{charId}        → per-character slot metadata
```

### Key Files

- `src/persistence/character-registry.ts` — CRUD operations, slot key helpers.
- `src/persistence/name-generator.ts` — Fantasy name list and `generateName()`.
- `src/persistence/legacy-migration.ts` — One-time migration from old global slots.

## Player Flow

- `F6` opens the save screen while playing (shows current character's 2 slots).
- The pause menu exposes `Save Game` for manual slot selection.
- The main menu `Continue` button loads the most recent save across all characters.
- The main menu `Load Game` button shows all saves across all characters, sorted by time.

## Auto-Save Rules

- The game auto-saves to the current character's slot `0` when:
  - The player descends to a new floor.
  - An enemy is defeated.
  - An item is picked up.
  - The player quits to the main menu ("Save and Quit").
  - The browser tab is closed or refreshed.
  - 60 seconds of active play time have elapsed since the last auto-save.
- A green "Game auto-saved." message appears in the log on each successful auto-save.
- The auto-save slot can be loaded or deleted from the load screen, but it cannot be targeted by manual saves.
- Test Room does not create a character and does not auto-save.

## Data Shape

- Engine state stores dungeon depth, player entity id, kill count, elapsed play time, and turn number.
- World state stores ECS component maps, tag sets, and the next entity id.
- Map state stores tile type and exploration state; tile visibility is recalculated after load.
- Message log state stores the visible history and current turn index.
- Session settings (optional, v2+) store renderer type, log category filters, log view mode, and panel layout.

## Compatibility

- Save files include a `version` field (`SAVE_VERSION` in `src/persistence/save-load.ts`).
- Version `0` is the dev-mode version — no migration guarantees. Incompatible saves are rejected.
- When the game approaches production, bump `SAVE_VERSION` to `1` and begin registering migrations.

### Adding a migration

1. Bump `SAVE_VERSION` in `src/persistence/save-load.ts` (e.g., `0` → `1`).
2. Register a migration in `src/persistence/migrations.ts`:

```ts
migrations.register(0, 1, (blob) => {
  // Transform blob from version 0 to version 1.
  // Return a new object — do not mutate the input.
  return { ...blob, newField: 'default' };
});
```

1. `parseSaveBlob()` automatically chains registered migrations from the saved
   version to `SAVE_VERSION`.
2. Each version may only have **one** outgoing migration to keep the chain
   unambiguous (e.g., both `0→1` and `0→2` is forbidden).

## Failure Modes

- Invalid or truncated save blobs are rejected before the active run is replaced.
- Browser storage quota or permission failures surface a player-facing error message.
- Auto-save failures are written to the in-game message log.

## Legacy Migration

Old saves from the global 5-slot system (`roguelike_save_0..4`, `roguelike_save_meta`)
are auto-migrated on first startup after the update:

1. A new character is created for the auto-save + first manual slot.
2. Each additional occupied manual slot becomes a separate character.
3. Old keys are cleaned up and a `roguelike_legacy_migrated` flag is set.
4. The migration runs once and is idempotent.

See `src/persistence/legacy-migration.ts`.
