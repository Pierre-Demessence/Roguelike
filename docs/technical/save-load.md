# Save and Load

Code: [`src/persistence/`](../../src/persistence/). The storage layer (`SaveStorage`, envelopes, checksums, both backends, `MigrationRegistry`) is the engine module `@pierre/ecs/modules/save`, documented by the README in that module's folder in the engine repo.

## Model

- Saves are JSON blobs wrapped in a checksummed envelope, stored in IndexedDB (default) or `localStorage` (fallback when IndexedDB is unavailable; `storage-provider.ts` probes at startup and warns).
- A character is a UUID, a generated name (`name-generator.ts`) and a save mode. There is no separate character registry: `listCharacters` derives characters from the envelope headers in storage.
- Each character has `SLOTS_PER_CHARACTER` slots (`character-registry.ts`): slot `AUTO_SAVE_SLOT` (0) and one manual slot `MANUAL_SAVE_SLOT` (1). The number of characters is capped by `MAX_CHARACTERS`; `0` means unlimited.
- `createCharacter` builds a record only; the character exists in storage once its first auto-save is written. Deleting a character deletes all its slots.
- The `saveIndex` signal (`src/ui/store.ts`) caches the slot list for the UI.

Storage key per slot: `roguelike_save_{charId}_{slot}`, plus `_prev` (backup) and `_tmp` (in-flight write) siblings.

## Save modes

| Mode | Manual save | On hero death |
|------|-------------|---------------|
| `permadeath` (default, `DEFAULT_SAVE_MODE`) | Blocked (`canManualSave`) | The character and all its slots are deleted |
| `adventure` | Allowed in the manual slot | Saves are kept |

The mode is stored on the envelope header (`SaveSlotMetadata.mode`) and on `SaveBlob.mode`; a header or blob without one reads as `adventure`. The `saveMode` signal (`save-mode.ts`) is set on new game and on load. In permadeath the pause menu hides "Save Game" and "Load Game"; "Save and Quit" auto-saves and returns to the main menu. The load screen shows a mode badge per save.

## Player flow

- `F6` opens the save screen on top of the pause menu.
- The pause menu offers `Save Game` and `Load Game` in adventure mode.
- The main menu `Continue` loads the most recent save across all characters (`getMostRecentSlot`); `Load Game` lists all saves, newest first.
- The Test Room has no character and never saves.

## Auto-save

`Game.tryAutoSave` writes slot 0 when the hero descends, a non-player entity dies, an item is picked up, the player quits to the menu, the tab is closed (`beforeunload`, best effort), and every 60 seconds of play (`AUTO_SAVE_INTERVAL_MS`). The kill, pickup and floor-transition triggers are coalesced at the end of the tick into one save, and no save is written while the hero is dead: `tryAutoSave` (tick end and the interval) returns early for a dead hero, and the `beforeunload` save checks that the game state is `playing` or `paused`, which death leaves synchronously. A successful write logs "Game auto-saved."; a failure logs an error. The auto-save slot can be loaded or deleted from the load screen but is never a manual-save target.

Storage writes and deletes for one character run one after another (`withCharacterLock`, `src/persistence/character-lock.ts`), so the permadeath delete waits for an auto-save still being written instead of being undone by it. The save blob itself is serialized when the save is requested, not when the write starts.

`onSaveToSlot`, `onLoadSave`, `onDeleteSave` and `onDeleteCharacter` return promises that reject on a storage or load failure; the save and load screens show the message. A failed delete refreshes the save list so the screen matches storage.

## Data shape

`SaveBlob` ([`src/persistence/save-load.ts`](../../src/persistence/save-load.ts)) holds `version`, `savedAt`, `characterId`, `mode`, and the sections `engine` (depth, hero id, kill count, elapsed time, game seconds, turn number, world seed), `world`, `map`, `log` and `session`. `SavedWorldData` is a stale hand copy of the world section (backlog), so read `serializeWorld` and `deserializeWorld` for the real shape.

- `world` serializes every registered component and tag through `World.toJSON`.
- `engine.worldSeed` reproduces the run: it derives every floor, and with `turnNumber` it derives the rolls of the next tick ([map-generation.md](map-generation.md#rng-and-reproducibility)). Loading a save and playing on gives the same outcomes as the run that was never saved.
- `map` stores each tile as `{ tileId, visualSeed }`; visibility is recomputed after load by the FOV system, and exploration travels in the hero's `Vision` component.
- `session` holds UI settings that travel with the save: renderer, log filters and view mode, static panel layout (the DevTools panel is excluded).

`parseSaveBlob` validates the top-level sections and runs `migrations.run`. Loading replaces the active run only after the blob parses and the hero exists and is alive (`Game.loadFromState`).

## Versioning

`SAVE_VERSION = 0` and is not bumped during development. `src/persistence/migrations.ts` registers no migrations; incompatible saves are discarded. The version is bumped at the preprod freeze (see [../roadmap.md](../roadmap.md)).

## Integrity

- **Envelope:** `{ checksum, header, payload }`. The checksum is a SHA-256 hex digest of the payload string; the header is the `SaveSlotMetadata` summary, so listing saves never parses payloads.
- **Write:** `SaveStorage.save` wraps the payload, copies the current envelope to `_prev`, then writes the new one. IndexedDB writes are single transactions. The `localStorage` backend writes `_tmp`, reads it back to verify, then writes the real key and removes `_tmp`.
- **Read:** the primary key is verified against its checksum; if it fails, `_prev` is tried; if both fail the slot reads as empty or corrupted.
- **Orphan recovery:** `recoverOrphanedSaves()` runs at startup, promotes a valid `_tmp` left by an interrupted write when the primary is missing or corrupt, and otherwise deletes it. It also removes obsolete `localStorage` keys (`roguelike_characters`, `roguelike_meta_*`).
- **Failures:** quota or permission errors surface as a player-facing message; truncated or invalid blobs are rejected before the active run changes.

IndexedDB uses database `roguelike`, object store `saves`.
