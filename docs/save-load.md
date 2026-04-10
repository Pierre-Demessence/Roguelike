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

- Save files include a `version` field. The current version is 2.
- Version 1 saves (without session settings) are accepted; per-save settings default to hardcoded values.
- Version 2 saves include an optional `session` field with per-save settings (renderer type, log filters, log view mode, panel layout).
- Future schema changes should add explicit migration steps before increasing the save version.

## Failure Modes

- Invalid or truncated save blobs are rejected before the active run is replaced.
- Browser storage quota or permission failures surface a player-facing error message.
- Auto-save failures are written to the in-game message log.
