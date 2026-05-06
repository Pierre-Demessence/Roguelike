# Save and Load

## Overview

- Save data is stored in IndexedDB (default) or `localStorage` (fallback) as versioned JSON blobs.
- Each character has its own isolated save slots: slot `0` (auto-save) and slot `1` (manual save).
- Saves are **self-describing**: each envelope includes a lightweight header with character metadata.
- Characters are discovered by scanning storage headers — no separate registry.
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

- Characters are discovered by scanning save envelope headers in storage.
- Each character has a UUID, auto-generated name, and save mode.
- Maximum 10 characters. Delete a character to make room for new ones.
- Deleting a character cascade-deletes all its save slots.
- `createCharacter()` is a pure function — the character is persisted when the first auto-save fires.
- A `saveIndex` signal in `src/ui/store.ts` caches the save list for reactive UI access.

### Storage Keys

```
roguelike_save_{charId}_0      → auto-save blob (with header)
roguelike_save_{charId}_1      → manual save blob (with header)
```

### Key Files

- `src/persistence/character-registry.ts` — CRUD operations, slot key helpers.
- `src/persistence/name-generator.ts` — Fantasy name list and `generateName()`.
- `@pierre/ecs/modules/save/save-storage.ts` ([engine repo](https://github.com/Pierre-Demessence/Entity-Cornponent-System-Engine/blob/main/src/modules/save/save-storage.ts)) — Abstract `SaveStorage` class, envelope types, checksum helpers.
- `@pierre/ecs/modules/save/local-storage-backend.ts` ([engine repo](https://github.com/Pierre-Demessence/Entity-Cornponent-System-Engine/blob/main/src/modules/save/local-storage-backend.ts)) — localStorage backend with atomic writes.
- `src/persistence/storage-provider.ts` — Roguelike-specific backend selection and key cleanup.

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
- Map state stores tile type, exploration state, terrain material id, and terrain visual seed; tile visibility is recalculated after load.
- Message log state stores the visible history and current turn index.
- Session settings (optional, v2+) store renderer type, log category filters, log view mode, and panel layout.

## Compatibility

- Save files include a `version` field (`SAVE_VERSION` in `src/persistence/save-load.ts`).
- Version `0` is the dev-mode version — no migration guarantees. Incompatible saves are rejected.
- Older dev saves without tile material ids or visual seeds load with inferred
  defaults: wall → basalt, floor → flagstone, stairs → stair stone, plus a
  deterministic coordinate-based visual seed.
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

## Save Integrity (Sturdy Saves)

Save data is protected by a layered defense against corruption and write
failures, implemented via an abstract `SaveStorage` base class with two
concrete backends.

### Storage Layer Architecture

```
SaveStorage (abstract base)           IndexedDBBackend (default)
├── save(): envelope + rotation       ├── rawWrite(): IDB readwrite transaction
├── load(): verify + _prev fallback   ├── rawRead(): IDB readonly transaction
├── delete(): real + _prev + _tmp     ├── rawDelete(): IDB readwrite transaction
└── recoverOrphans(): scan + promote  └── rawKeys(): getAllKeys()
                                      LocalStorageBackend (fallback)
                                      ├── rawWrite(): tmp → verify → swap
                                      ├── rawRead(): localStorage.getItem
                                      ├── rawDelete(): localStorage.removeItem
                                      └── rawKeys(): enumerate localStorage
```

- **Shared (base class)**: envelope wrapping, SHA-256 checksums, backup rotation
  (`_prev`), safe read with fallback, orphan recovery.
- **IndexedDB** (default): uses real IDB transactions for atomic writes.
  Database `roguelike`, object store `saves`, out-of-line keys.
- **localStorage** (fallback): used when IndexedDB is unavailable (e.g. some
  private browsing modes). Uses a `_tmp → verify → promote` dance for manual
  atomicity.
- **Backend selection**: `storage-provider.ts` probes IndexedDB on startup;
  falls back to localStorage automatically with a console warning.

> All persistence — save blobs, character metadata, and slot listings — flows
> through the `SaveStorage` abstraction. No direct localStorage access needed.

### Save Envelope

Every save entry is wrapped in a JSON envelope:

```json
{
  "checksum": "<hex SHA-256>",
  "header": { "characterId": "...", "characterName": "...", "savedAt": "...", ... },
  "payload": "<serialized SaveBlob JSON>"
}
```

The `header` stores lightweight metadata (`SaveSlotMetadata`) extracted at save
time. It enables listing saves without parsing the full payload. The checksum
covers the exact byte sequence of the payload string.

### Atomic Write Pipeline

1. Create envelope (SHA-256 checksum + payload).
2. Write envelope to `key_tmp` and read back to verify.
3. Rotate: copy current `key` to `key_prev` (backup).
4. Promote: write envelope to `key`.
5. Clean up `key_tmp`.

If any step fails, the previous valid save and backup are preserved.

### Safe Read with Fallback

1. Read primary key → verify checksum → return payload if valid.
2. If corrupt, read `key_prev` → verify → return with warning.
3. If both corrupt → return null (save lost).

### Orphan Recovery

On game startup, `recoverOrphanedSaves()` scans for leftover `_tmp` keys
(from interrupted writes). Valid orphans are promoted to real keys if the
primary is missing or corrupt; otherwise they're cleaned up.

### Storage Keys (per slot)

```
roguelike_save_{charId}_{slot}        → current save (envelope)
roguelike_save_{charId}_{slot}_prev   → backup (previous envelope)
roguelike_save_{charId}_{slot}_tmp    → temporary (during write only)
```

### Key Files

- `@pierre/ecs/modules/save/save-storage.ts` ([engine repo](https://github.com/Pierre-Demessence/Entity-Cornponent-System-Engine/blob/main/src/modules/save/save-storage.ts)) — `SaveEnvelope`, `computeChecksum`,
  abstract `SaveStorage` class.
- `@pierre/ecs/modules/save/indexed-db-backend.ts` ([engine repo](https://github.com/Pierre-Demessence/Entity-Cornponent-System-Engine/blob/main/src/modules/save/indexed-db-backend.ts)) — `IndexedDBBackend` (default).
- `@pierre/ecs/modules/save/local-storage-backend.ts` ([engine repo](https://github.com/Pierre-Demessence/Entity-Cornponent-System-Engine/blob/main/src/modules/save/local-storage-backend.ts)) — `LocalStorageBackend` (fallback).
- `src/persistence/storage-provider.ts` — Backend factory, `storage` singleton,
  `recoverOrphanedSaves()`.

## Legacy Migration

Old saves from the global 5-slot system (`roguelike_save_0..4`, `roguelike_save_meta`)
are auto-migrated on first startup after the update:

1. A new character is created for the auto-save + first manual slot.
2. Each additional occupied manual slot becomes a separate character.
3. Old keys are cleaned up and a `roguelike_legacy_migrated` flag is set.
4. The migration runs once and is idempotent.

See `src/persistence/legacy-migration.ts`.
