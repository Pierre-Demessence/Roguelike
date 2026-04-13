# Save and Load

## Overview

- Save data is stored in `localStorage` as versioned JSON blobs.
- Slot `0` is reserved for auto-save.
- Slots `1` through `4` are manual save slots.

## Player Flow

- `F6` opens the save screen while playing.
- The pause menu exposes `Save Game` for manual slot selection.
- The main menu `Continue` button loads the most recent save across all slots.
- The main menu `Load Game` button always opens the slot browser, even when every slot is empty.

## Auto-Save Rules

- The game auto-saves to slot `0` when:
  - The player descends to a new floor.
  - An enemy is defeated.
  - An item is picked up.
  - The player quits to the main menu ("Save and Quit").
  - The browser tab is closed or refreshed.
  - 60 seconds of active play time have elapsed since the last auto-save.
- A green "Game auto-saved." message appears in the log on each successful auto-save.
- The auto-save slot can be loaded or deleted from the load screen, but it cannot be targeted by manual saves.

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
