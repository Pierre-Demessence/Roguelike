# Review 4: Bugs, persistence, UI and rendering

Scope: `src/persistence/`, `src/ui/`, `src/rendering/`, `src/dev/`, plus test quality across the repo.

Evidence: `npx tsc --noEmit` clean; `npx eslint src` 0 errors, 1 warning (`src/ui/components/DevPowerBreakdown.tsx:46`, `react/no-array-index-key`); `npx vitest run` 79 files / 877 tests pass. Findings marked **[browser]** were reproduced against the running dev server (Test Room, Playwright; no saves touched). Findings marked **[read]** come from reading code only; **[inferred]** means a runtime ordering argument I did not execute.

## Summary

- The persistence core (envelope + checksum, `_prev`/`_tmp` recovery, `asEntityId` validation on load) is sound. The weak spots are around it: autosave timing, silent async errors in the UI, and zero tests on `Game`.
- Three most important findings: (1) autosave can write a dead-player save that cannot be loaded; (2) every save/load/delete failure is swallowed by `void promise` in `getActions`, so the UI never shows an error; (3) the "Menu" launcher button leaves the game running behind the pause menu **[browser]**.
- Rendering: the main canvas and the minimap both stretch non-uniformly after window or panel resize **[browser]**; the viewport is computed once.
- UI rules: `title=` is used as an HTML attribute in about 20 places, and the minimap conveys enemy/player/item by color only.
- Tests: 877 pass but `Game`, `main.tsx` input, the screens and every `.tsx` component are untested, and the vitest globs make `.tsx` invisible to coverage.

## Findings

### 1. Autosave can capture a dead player and produce an unloadable save — important, M [inferred]

- `src/game/game.ts:250-262`: the non-player `EntityDied` handler and the `ItemPickedUp` handler call `tryAutoSave()`.
- `src/game/game.ts:1186-1195` → `src/persistence/save-slots.ts:108-109`: `tryAutoSave` calls `saveToSlot`, which runs `engine.getSerializableState()` synchronously, before the first `await`. `Game.state` is still `'playing'` (`game.ts:1188`).
- Engine tick order (`Entity-Cornponent-System-Engine/src/tick-runner.ts:58-63`): `scheduler.run`, then `events.flush`, then `onTickComplete`. `handlePlayerDeath` only runs in `onTickComplete` (`game.ts:158-160`), after the events were dispatched.
- Scenario: the player kills a monster on a turn where another monster also kills the player. Events flush, `EntityDied` (monster) fires, the dead player is serialized into slot 0, and only then does `handlePlayerDeath` run. In adventure mode the autosave slot is now dead; `loadFromState` throws "Save data cannot resume a dead player." (`game.ts:675-677`) and, with finding 2, nothing is shown. In permadeath mode the in-flight `storage.save` can land after `deleteCharacterRecord` (`game.ts:636-642`), recreating a ghost character that appears in the Load list and cannot be loaded.
- Direction: skip autosave when `world.dead.has(playerId)`, or defer the autosave to `onTickComplete` after the death check; in `handlePlayerDeath`, await any in-flight save before deleting.

### 2. Save, load and delete errors never reach the UI — important, S–M [read]

- `src/game/game.ts:461` (`onLoadSave`), `:465` (`onSaveToSlot`), `:473-476` (`onDeleteSave`) wrap the promise in `void ...`. The type is `=> void`, so the `try/catch` blocks in `src/ui/screens/LoadScreen.tsx`, `SaveScreen.tsx` and `MainMenu.tsx` cannot catch anything, and the carefully written `toStorageError` messages (`save-slots.ts:117-122`) are never displayed.
- Scenarios: Continue/Load on a corrupt, dead, or old-format save does nothing (user sees a dead button). `SaveScreen` calls `popScreen()` right after `onSaveToSlot`, so a quota error looks like success. `onDeleteSave` removes the slot from `saveIndex` optimistically (`game.ts:474`); if the delete fails it reappears only after the next refresh.
- Direction: make the three actions return `Promise<void>`, await them in the screens, show the error in the screen.

### 3. "☰ Menu" launcher opens the pause menu without pausing — important, S [browser]

- `src/ui/panels/PanelLauncher.tsx:23` only does `pushScreen('pause-menu')`. Escape goes through `handleEscape` (`game.ts:541-560`), which also sets `state = 'paused'` and cancels targeting.
- Reproduced: Test Room, click Menu, press `.` twice with the pause menu showing: the HUD went from `T:1` to `T:3`. Movement keys, autosave timers (`handleRealtimeTick`), and targeting continue behind the overlay.
- Direction: route the button through a Game action that does what Escape does, or make `handleInput` ignore keys while `topScreen` is non-null.

### 4. Main canvas distorts after a window resize — important, M [browser]

- `src/rendering/base-renderer.ts:47-51` computes `vpW` (capped at 80) and `vpH` once in the constructor; there is no resize listener anywhere in `src/rendering` or `main.tsx`. The canvas is CSS-stretched to 100%.
- Reproduced: opened at 996×938 (buffer 992×928), resized to 1500×700; the canvas displays at 1500×700, scale x 1.51 / y 0.75, so tiles are squashed. Above 80 tiles wide (2560 px at `TILE_SIZE = 32`, `src/config/constants.ts:11`) the same happens without any resize.
- Direction: recompute viewport and canvas size on `resize`, or letterbox with a uniform scale.

### 5. Minimap canvas buffer is never sized to the panel — important, S [browser]

- `src/game/game.ts:835` and `:978` call `updateSize(canvas.width || 200, canvas.height || 200, ...)`. A new canvas is 300×150, which is truthy, so the fallback never applies. `updateSize` (`src/rendering/minimap-renderer.ts:138-150`) sets the buffer to the same 300×150 and is never re-run on panel resize.
- Reproduced: the minimap canvas is 300×150 but displayed at 285×259 (CSS `100%`/`100%`, `MinimapPanel.tsx:30`), so it is stretched about 0.95× horizontally and 1.73× vertically; cells are not square.
- Related: the ref callback at `MinimapPanel.tsx:27-30` is recreated each render and calls `setMinimapCanvas` every time.
- Direction: size the buffer from `getBoundingClientRect` via a `ResizeObserver`, call `updateSize` from it.

### 6. Inspect panels and tooltips go stale — important, M [read]

- `src/game/game.ts:349-371` snapshots status once into `inspectedEntities`; `InspectPanel.tsx:17` and `ItemInspectPanel.tsx` just read the snapshot. HP and gear shown never update while the target takes damage (only removal on death, `game.ts:253-258`).
- `applyDescend`/`applyJumpToFloor` build a new `World` via `generateLevel()` (`game.ts:416`) but do not clear `inspectedEntities`/`inspectedItems` (compare `loadFromState` `:697-698` and `quitToMenu` `:796-797`, which do). New-world entity ids collide with old ones, so an open panel can silently describe a different, unrelated entity, and `EntityDied` for a new entity closes the old panel.
- `src/ui/components/MapTooltip.tsx:76-82`: `useMemo` is keyed only on `tile.x/y`, `state`, `targeting`. `hoveredTile` is stored in world coordinates (`main.tsx:82-85`) and only updates on `mousemove`. When the player moves and the camera scrolls with the mouse idle, the tooltip shows stale data and the hover highlight (`base-renderer.ts:117`) sits on a different screen tile.
- Direction: close the inspect panels on floor change; refresh on `TurnCompleted`; recompute `hoveredTile` on camera change and depend the memo on `turnNumber`.

### 7. Keyboard handlers ignore modifier keys — important, S [read]

- `src/game/game.ts:563-624`: `f`/`F` enters ranged targeting for any modifiers, so Ctrl+F (browser find) is hijacked. `src/ui/panel-keys.ts:19-30` toggles panels on `c/e/i/l/m` with Ctrl/Meta/Alt held (Ctrl+C copy, Ctrl+L, Ctrl+E, Ctrl+I, Ctrl+M are swallowed). `cancelAutoPath()` (`game.ts:575`) fires on a bare Shift or Ctrl keydown. No `ctrlKey/metaKey/altKey` check exists in `src/`.
- Direction: early return when a modifier (other than Shift where meaningful) is held.

### 8. README keys do not exist — important, S [read]

- `src/ui/input.ts:3-12` `KEY_MAP` has only arrows, `g`, `,`, `.`, `>`. No diagonal, vi-keys or numpad moves, although `README.md` advertises them (README accuracy is Review 1's lane; the missing input is mine). Diagonals are mouse-only (`tileToAction` in `main.tsx`), so keyboard players cannot move diagonally.
- Direction: add the keys, or fix the README.

### 9. Stuck click-suppression flags in `main.tsx` — important, S [read]

- `main.tsx:33-48,146-155`: `justDropped` (set on canvas `drop`) and `justDismissedMenu` (set on capture-phase `mousedown` when a context menu is open) are cleared only inside the canvas `click` handler. An HTML5 drop does not fire `click`, and a dismissing mousedown outside the canvas fires no canvas click. The flag stays true and the next real click on the map is swallowed.
- Scenario: drag an item from the inventory onto the map to drop it; the next click to move/auto-path does nothing.
- Direction: clear both flags on a short timeout or on the next `mousedown` on the canvas.

### 10. `title=` attribute used for tooltips — important (user rule), M [read]

Locations: `FloatingPanel.tsx:265,267,271`; `PanelLauncher.tsx:42`; `MessageLogPanel.tsx:61,168,186,194`; `LoadScreen.tsx:115`; `CharacterCreation.tsx:240`; `DevToolsPanel.tsx:109-232`; `PowerBudgetPanel.tsx:70,87,96,129`. These do not work on touch or focus. Note that the launcher button's `title` only repeats its visible label (drop it) and the log buttons are icon-only (they need a real tooltip). `DevToolsPanel`/`PowerBudgetPanel` are dev-only (lower priority). Direction: a shared tooltip component for hover/focus/tap.

### 11. Minimap meaning carried by color alone — important (user rule), M [read]

- `src/rendering/minimap-renderer.ts` draws enemies, the player and items as 1-cell red/green/cyan squares. The user is red-green colorblind.
- `tileColor` (`:129-136`) gives every passable, non-sight-blocking tile except `flagstone_floor` the "stairs" color, so water, lava, an open door and the stairs all look the same, and a hazard is not distinguishable from the exit.
- Direction: shape or size differences for entities (player ring, enemy cross, item dot) and distinct tile categories; drive tile category from the tile def, not an id exception.

### 12. Remaining minor persistence issues

- Stale type and fixture: `SavedWorldData` still declares `nextId` (`src/persistence/save-load.ts:27`); the engine payload uses `entities`. The fixture `save-load.test.ts:12` (`world: { nextId: 1 }`) mirrors the stale shape, and `parseSaveBlob` (`save-load.ts:94-101`) only checks `asObject(root.world)`, so the test cannot catch a payload `loadJSON` would reject. [read]
- `blob.session` is applied unvalidated (`game.ts:719` → `settings.ts:41`). [read]
- Three different `SAVE_KEY_PATTERN`s (`character-registry.ts:15`, `save-slots.ts:15`, `storage-provider.ts:9`) and duplicate `MANUAL_SAVE_SLOT` (`character-registry.ts:14`, `save-slots.ts:13`). `createMetadata` defaults mode to `'adventure'`, while the default save mode is `'permadeath'`. [read]
- `beforeunload` save (`game.ts:80-86`) is async and fire-and-forget; the browser will usually kill it before the checksum and write complete. Only the periodic autosave protects the player. [read]
- Every non-player kill and every pickup triggers a full-world autosave (`game.ts:250-262`); several can be in flight before the first sets `lastAutoSaveElapsed` (`:1195`). With the localStorage fallback, the main, `_prev` and `_tmp` copies of each save multiply the stored size and quota risk. [inferred]
- `quitToMenu` (`game.ts:790-797`) starts `tryAutoSave()` un-awaited and then resets state; the continuation logs "Game auto-saved." into whatever log is current afterwards (`:1197-1202`). [read]
- `crypto.subtle` (engine checksum) and `crypto.randomUUID` (`character-registry.ts:40`) need a secure context; plain-HTTP LAN dev hosting breaks saves. [inferred]

### 13. Remaining minor UI issues

- `FloatingPanel.tsx:114-126`: `onTitlePointerUp` trusts `el.dataset.dragX/dragY`, which are never cleared; a plain title click after a resize (or `clampAll` after a window resize) snaps the panel back to its last dragged position. No `pointercancel` handler. [read]
- `ContextMenu.tsx:51,74,85`: group entries open only on `onMouseEnter`; no click, focus or keyboard path. Entries capture `dx, dy` / `entityId` at open time (`context-menu-entries.ts:33-61`); acting after the target moved or died depends on the action validating. [read]
- `InventoryPanel.tsx:37-52`: `hoveredItemTooltip` is set on `mouseenter` and cleared only on `mouseleave`; if a slot unmounts under the cursor (item used/dropped) the tooltip sticks. [read]
- `MessageLogPanel.tsx:70-80` renders "— Turn0 —" with no space between "Turn" and the number (seen in the live DOM). [browser]
- The log keeps 200 messages but only the last 50 reach the panel (`ui-sync-listener.ts:204`, `message-log.ts:47,83`), so the filter, search and "Copy log" operate only on the last 50. [read]
- `panel-manager.ts` `DEFAULT_PANELS` are computed from `window.innerWidth/innerHeight` at module load. [read]
- `contextMenu`, `hoveredItemTooltip`, `targetingState` and `powerBudget` are not reset in `loadFromState`/new game. [read]
- `window.addEventListener('keydown', e => ...)` (`game.ts:169`) is anonymous and never removed (only matters for HMR). [read]

### 14. Remaining minor rendering issues [read]

- Camera is not clamped to map bounds (`base-renderer.ts:93-94`), so edges show empty margin. May be intended.
- Remembered items and corpses are drawn from live world state (`base-renderer.ts:74-80`, `tile-renderer.ts:191`), not a snapshot, so a change out of sight (item picked up by a monster, corpse removed) is reflected on a remembered tile, leaking information. The minimap skips these entities while the main view shows them.
- Autotile neighbour lookup (`tile-renderer.ts:112-118`) reads the real neighbour, including unexplored tiles.
- `+N` stack badges count `entities.size` on visible tiles (`base-renderer.ts:228-229`), including entities that may not draw anything (not checked which exist).

## Test quality — top gaps

1. **`Game` has no tests.** No test covers save → load round trip with a real `World` (Vision `explored`, the AI `Set`, inventory ids), autosave, death/permadeath deletion, descend/jump, or `handleInput`. Findings 1, 6, 7 and 12 are all in this blind spot.
2. **No `.tsx` coverage by design:** `vitest.config.ts:12` includes only `src/**/*.test.ts` in the node environment, and coverage includes `src/**/*.ts` (`:16`). `main.tsx` handlers, `FloatingPanel`, `ContextMenu` and the screens (finding 2, 9, 13) cannot be tested as configured.
3. **Fixtures that hide real shapes:** `save-load.test.ts:12` uses the obsolete `nextId` payload.
4. **Tests that assert little:**
   - `permadeath.test.ts:74` ("allows auto-save for permadeath mode") only asserts that a mocked storage was not stopped.
   - `storage-provider.test.ts` only checks constructors.
   - `rendering/tile-renderer.test.ts:11` checks `not.toContain('resolveAutotileVariant')` on `AsciiRenderer.prototype`, which cannot fail meaningfully, and another test there duplicates `autotile-resolver` tests without exercising `TileRenderer`.
   - `ui/components/HudStrip.test.ts` calls the component function directly and walks the vnode tree (depends on implementation shape).
5. **Behaviour pinned that is questionable:** `minimap-renderer.test.ts` encodes "only visible tiles" for entities, which is the inconsistency in finding 14.
6. `fov.test.ts` and `camera.test.ts` are good models.

## Out of scope

- Review 3: door tile `oak_door_closed` has `opensTo` (`src/types/tile-registry.ts:24`) with no consumer found, and `vision.dirty` is never set on tile changes (`src/systems/fov.ts`), so a door opening would not refresh FOV.
- Review 3: the Test Room Character panel shows `PER 320 (+310)` (live DOM); likely dev setup, not checked.
- Review 1: README advertises keys that `input.ts` lacks (finding 8 covers the code side).
- Review 2: `World` accessor fields vs `getStore(def)`; `Game` is 1261 lines mixing orchestration, save, UI signal and input handling.
