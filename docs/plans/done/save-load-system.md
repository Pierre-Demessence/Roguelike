# Save / Load System & Save Slot Manager

Combines two IDEA-BOX entries:

- **Save / load system** — JSON serialization of World state to localStorage; version tags
- **Save slot manager** — Multiple named saves with metadata (level, playtime, date)

## Requirements (EARS)

### Core Save/Load

- R1: WHEN the player triggers "Save Game", THE SYSTEM SHALL serialize the full game
  state to a JSON blob and persist it to a named localStorage slot.
- R2: WHEN the player triggers "Load Game" and selects a valid save slot, THE SYSTEM
  SHALL deserialize the blob, reconstruct all runtime objects, and resume play from
  the exact saved state.
- R3: THE SYSTEM SHALL tag every save blob with a `version` field so future code can
  detect and migrate (or reject) incompatible saves.
- R4: IF a save blob fails validation or deserialization, THEN THE SYSTEM SHALL show
  an error message and leave the current game state unchanged.

### Save Slot Manager

- R5: THE SYSTEM SHALL support 1 auto-save slot (slot 0) + up to 4 manual save
  slots (slots 1–4), for a total of 5 slots.
- R6: WHEN creating a save, THE SYSTEM SHALL store metadata alongside the blob:
  slot name, dungeon level, kill count, player HP, play time, and ISO timestamp.
- R7: WHEN the player opens the Load screen, THE SYSTEM SHALL display all occupied
  slots with their metadata and allow selection.
- R8: WHEN the player selects an occupied slot for saving, THE SYSTEM SHALL confirm
  overwrite before replacing the data.
- R9: THE SYSTEM SHALL allow deleting any save slot (including auto-save) from
  the Load screen, with a confirmation dialog.

### Auto-save

- R10: WHEN the player descends to a new floor, THE SYSTEM SHALL auto-save to a
  dedicated auto-save slot (slot 0, labeled "Auto-save").
- R11: THE SYSTEM SHALL also auto-save on a regular interval (e.g. every 60 seconds
  of play time) while `state === 'playing'`.
- R12: The auto-save slot SHALL behave like a normal slot in the Load screen but
  cannot be manually saved to or renamed.

### Integration

- R13: WHEN the player presses a "Save" keybind (or menu button) while `state === 'playing'`,
  THE SYSTEM SHALL open the Save UI.
- R14: WHEN the player is on the Main Menu, a "Continue" button SHALL appear that
  loads the most recent save (by timestamp across all slots including auto-save).
  It SHALL display a brief preview (dungeon level, play time, date). It SHALL be
  greyed out / disabled if no saves exist.
- R15: WHEN the player is on the Main Menu, a "Load Game" button SHALL always be
  clickable. It opens the Load screen which shows all slots — empty slots are
  shown as empty. If no saves exist the screen simply shows all slots empty.
- R16: WHEN the player selects "Delete" on an occupied slot in the Load screen,
  THE SYSTEM SHALL show a confirmation dialog before deleting.
- R17: WHEN a game is loaded successfully, THE SYSTEM SHALL clear UI screen stack,
  set state to `'playing'`, and render the first frame immediately.

---

## Serialization Surface

What needs to be saved (derived from codebase analysis):

### Engine-level

| Field | Type | Notes |
|-------|------|-------|
| `dungeonLevel` | `number` | Current depth |
| `playerId` | `EntityId` | Numeric ID |
| `killCount` | `number` | For death screen / stats |
| `state` | `GameState` | Always saved as `'playing'` |
| `elapsedTime` | `number` | **New field** — accumulated play time in ms |

### World

| Field | Type | Notes |
|-------|------|-------|
| `nextId` | `number` | Entity ID counter — critical for uniqueness |
| Component stores (×8) | `Map<EntityId, T>` | Serialize as `[key, value][]` entries |
| Tag sets (×3) | `Set<EntityId>` | Serialize as `number[]` |

### GameMap

| Field | Type | Notes |
|-------|------|-------|
| `width`, `height` | `number` | |
| `tiles` | `Tile[][]` | Save `type` + `explored` per tile; `visible` resets to `false` on load |
| `rooms` | `Rect[]` | Saved for future reference (stair placement, etc.) |

### MessageLog

| Field | Type | Notes |
|-------|------|-------|
| `messages` | `Message[]` | Full log up to `maxMessages` |

### Not saved (ephemeral / re-derived)

- EventBus listeners — re-registered on load via `registerCombatLogListeners()`
- UI signals (`playerStatus`, `logMessages`, `screenStack`) — synced from engine on first frame
- Renderer instances — recreated from canvas ref
- Systems array — stateless, recreated
- `pendingAction` — always `null` between turns
- `rendererType` — already in its own localStorage key
- `visible` flag on tiles — recalculated by FOV system on first turn

---

## Save Blob Schema (v1)

```jsonc
{
  "version": 1,
  "savedAt": "2026-04-10T12:00:00.000Z",
  "engine": {
    "dungeonLevel": 3,
    "playerId": 0,
    "killCount": 7,
    "elapsedTime": 184200
  },
  "world": {
    "nextId": 42,
    "positions": [[0, { "x": 10, "y": 5 }], ...],
    "renderables": [[0, { "glyph": "@", "fgColor": "#fff", ... }], ...],
    "fighters": [...],
    "ais": [...],
    "items": [...],
    "equippables": [...],
    "inventories": [...],
    "equipments": [...],
    "players": [0],
    "blockers": [0, 3, 5],
    "dead": [12]
  },
  "map": {
    "width": 80,
    "height": 60,
    "tiles": [[{ "type": 0, "explored": false }, ...], ...],
    "rooms": [{ "x": 5, "y": 3, "w": 8, "h": 6 }, ...]
  },
  "log": {
    "messages": [
      { "text": "You hit the orc for 4 damage.", "color": "#c33", "count": 1 }
    ]
  }
}
```

### Slot Metadata (separate localStorage key)

```jsonc
// Key: "roguelike_save_meta"
{
  "slots": [
    {
      "index": 0,
      "name": "Auto-save",
      "isAutoSave": true,
      "dungeonLevel": 3,
      "killCount": 7,
      "playerHp": 15,
      "playerMaxHp": 20,
      "elapsedTime": 184200,
      "savedAt": "2026-04-10T12:00:00.000Z",
      "version": 1
    },
    null, // empty slot
    null,
    null,
    null
  ]
}
```

Save data key per slot: `roguelike_save_0`, `roguelike_save_1`, etc.

---

## Design

### New files

| File | Purpose |
|------|---------|
| `src/systems/save-load.ts` | `serialize(engine)` and `deserialize(blob, engine)` functions |
| `src/systems/save-slots.ts` | Slot CRUD: `listSlots`, `saveToSlot`, `loadFromSlot`, `deleteSlot` |
| `src/ui/screens/SaveScreen.tsx` | Save UI — shows slots 1–4 (manual only), save/overwrite |
| `src/ui/screens/LoadScreen.tsx` | Load UI — shows all 5 slots (auto + manual), load/delete with confirmation |

### Modified files

| File | Change |
|------|--------|
| `src/core/engine.ts` | Add `elapsedTime` tracking; expose `getSerializableState()` and `loadFromState(blob)` methods |
| `src/core/world.ts` | Add `toJSON()` / `static fromJSON(data)` methods |
| `src/map/game-map.ts` | Add `toJSON()` / `static fromJSON(data)` methods |
| `src/ui/message-log.ts` | Add `toJSON()` / `static fromJSON(data)` methods |
| `src/ui/screens/MainMenu.tsx` | Add "Continue" button (greyed out if no saves, shows brief preview) + "Load Game" button (always clickable) |
| `src/ui/screens/PauseMenu.tsx` | Add "Save Game" button |
| `src/ui/store.ts` | Add `save-screen` and `load-screen` to `ScreenId` union |
| `src/ui/input.ts` | (Optional) Add save/load keybind |
| `src/types/system.ts` | Add `'save-screen' \| 'load-screen'` to screen types if needed |

### Serialization strategy

- `toJSON()` on World, GameMap, MessageLog return plain objects (no class instances).
- `fromJSON()` static factories reconstruct class instances from plain data.
- Maps serialize as `Array.from(map.entries())`, deserialize with `new Map(entries)`.
- Sets serialize as `Array.from(set)`, deserialize with `new Set(array)`.
- Tile `visible` flag is always set to `false` on load (FOV recalculates next frame).
- Version field enables future migrations — loader checks version and applies
  transforms if needed.

### Load flow

1. User selects slot → `loadFromSlot(index)` reads localStorage.
2. Blob parsed → version check → `engine.loadFromState(blob)`.
3. Inside `loadFromState`:
   - `World.fromJSON(blob.world)` reconstructs world.
   - `GameMap.fromJSON(blob.map)` reconstructs map.
   - `MessageLog.fromJSON(blob.log)` reconstructs log.
   - Engine fields restored (`dungeonLevel`, `playerId`, `killCount`, `elapsedTime`).
   - `registerCombatLogListeners()` re-attaches event listeners.
   - State set to `'playing'`.
   - UI signals synced (popAllScreens, sync player status + log).
   - First render triggered.

### Play time tracking

- Engine gains `elapsedTime: number` (ms) and `lastTickTime: number | null`.
- On each `runSystems()` call while `state === 'playing'`:
  `elapsedTime += Date.now() - lastTickTime`.
- `lastTickTime` set to `Date.now()` when entering playing state, cleared when
  leaving.
- Saved as part of engine blob; displayed in slot metadata as "HH:MM".

### localStorage budget

- Rough blob size estimate: ~80×60 tiles × ~20 bytes/tile ≈ 96 KB for map alone.
  Total with entities ≈ 100–200 KB per save. 5 slots ≈ 1 MB. Well within the
  ~5 MB localStorage limit.

---

## Tasks

- [x] **T1 — World serialization**: Add `toJSON()` / `static fromJSON()` to `World`.
  Write unit-friendly pure functions. Serialize all 8 component stores + 3 tag
  sets + `nextId`.
- [x] **T2 — GameMap serialization**: Add `toJSON()` / `static fromJSON()` to
  `GameMap`. Tiles serialize compactly (type + explored only). Rooms as
  `{x,y,w,h}` arrays.
- [x] **T3 — MessageLog serialization**: Add `toJSON()` / `static fromJSON()` to
  `MessageLog`.
- [x] **T4 — Engine serialize/deserialize methods**: Add `getSerializableState()`
  returning the full blob, and `loadFromState(blob)` reconstructing everything.
  Add `elapsedTime` tracking. Add version constant.
- [x] **T5 — Save slot manager**: Create `src/systems/save-slots.ts` with
  `listSlots()`, `saveToSlot(index, engine)`, `loadFromSlot(index)`,
  `deleteSlot(index)`, `getMostRecentSlot()`. Manages metadata key + per-slot
  data keys in localStorage. Slot 0 is reserved for auto-save.
- [x] **T6 — Save Screen UI**: Create `SaveScreen.tsx` — lists 5 slots, shows
  metadata for occupied ones, confirm-overwrite dialog, save action.
- [x] **T7 — Load Screen UI**: Create `LoadScreen.tsx` — lists occupied slots with
  metadata, load action, delete action.
- [x] **T8 — Menu integration**: Add "Continue" + "Load Game" to MainMenu.
  "Continue" loads most recent save (greyed out if none; shows brief preview).
  "Load Game" always opens LoadScreen (shows empty slots if none).
  Add "Save Game" to PauseMenu. Register new screen IDs in store.
- [x] **T9 — Auto-save**: Auto-save to slot 0 on floor descent and on a
  configurable interval (default 60 s). Auto-save slot is read-only in SaveScreen
  but loadable/deletable in LoadScreen.
- [ ] **T10 — Keybind (optional)**: Add quicksave/quickload keybinds (e.g., F5/F9)
  that save/load to slot 1 without opening UI.
  Not implemented in this change. `F6` opens the Save screen instead of performing a silent quicksave.
- [x] **T11 — Validation & error handling**: Version check on load. Graceful
  failure with user-facing error message. Guard against corrupted/truncated blobs.
- [x] **T12 — Manual testing & edge cases**: Save → load round-trip. Save on floor
  3 → load → verify dungeon level, player HP, inventory, equipment, enemy
  positions, explored tiles, message log. Overwrite existing save. Delete save
  (with confirmation). Continue from main menu. Load from main menu. Auto-save
  triggers on descent and interval.

---

## Edge Cases & Risks

- **Entity ID continuity**: `nextId` must be saved; otherwise new entities after
  load could collide with existing IDs.
- **EventBus re-registration**: Listeners aren't saved — must call
  `registerCombatLogListeners()` after load.
- **Renderer state**: Renderer holds no game state — safe to ignore. But must call
  initial render after load.
- **Mid-turn save**: Save only happens between turns (`pendingAction === null`), so
  game is always in a clean state.
- **localStorage quota**: If write fails (quota exceeded), catch the error and
  notify the user.
- **Version migration**: v1 schema is the baseline. Future changes add a migration
  function per version bump. Loader applies migrations sequentially
  (v1 → v2 → v3 → current).

---

*Created: 2026-04-10*
