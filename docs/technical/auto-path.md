# Auto-Path

Click-to-move walks the player along a computed path, one step per turn, with a short animated delay between steps. The A* search itself is the engine module `@pierre/ecs/modules/pathfinding` (grid-agnostic, documented in that module's README in the engine repo).

## Path planning

`findMapPath` in [`src/mechanics/map-pathfinding.ts`](../../src/mechanics/map-pathfinding.ts) adapts the engine's `findPath` to `GameMap`. It treats out-of-bounds and `map.isBlocked` tiles as impassable and returns the waypoints excluding the start and including the target, or `null` when unreachable. Entities are ignored at plan time; each step re-validates at runtime.

Paths are 8-directional, so a click-to-move route can include diagonal steps. The keyboard has no diagonal bindings ([`src/ui/input.ts`](../../src/ui/input.ts) maps arrows only); diagonal movement exists only through click-to-move and the "Move here" context-menu entry.

| Consumer | `fogOfWar` option | Effect |
|----------|-------------------|--------|
| `AutoPathController.request` (`src/game/auto-path-controller.ts`) | the player's `Vision` | Only explored tiles are traversable |
| `chaseTarget` in `src/systems/ai.ts` | none | Monsters are not fog-limited; the AI re-plans every turn and falls back to greedy stepping when no path exists |

## Entry points

`src/main.tsx` handles a canvas click by distance to the player (Chebyshev):

| Click | Behaviour |
|-------|-----------|
| Same tile or adjacent | Single action (`wait`, move, or attack) |
| Visible enemy within range of an equipped ranged weapon | `rangedAttack` |
| Distant tile | `requestAutoPath` (calls `AutoPathController.request`); if it returns `false` (no path), a naive single step is submitted |

The context menu entry "Move to" on a distant tile also calls `requestAutoPath` (`src/ui/context-menu-entries.ts`).

## Controller (`src/game/auto-path-controller.ts`)

`AutoPathController` reaches the game through the `AutoPathHost` interface (state, world, map, log, active entity, `runTurn`, `maybeAutoSave`, `requestRender`, visible-enemy check), all read lazily because the world and map are swapped on floor changes and loads. `Game` builds one controller and delegates to it from `getActions()` and its cancel sites.

| Member | Role |
|--------|------|
| `AUTO_PATH_STEP_DELAY_MS` | Delay between steps |
| `request(tx, ty)` | Plans the path, stores it, publishes the overlay, schedules the first step. Returns `false` when the game is not `playing`, there is no active entity, or no path exists (logs "No path to that tile.") |
| `runStep()` (private) | Validates the next tile, submits one `move` action through the host's `runTurn`, checks the interrupts below, schedules the next step |
| `cancel()` | Clears the path, the pending timeout and the overlay |
| `isActive` | True while waypoints remain |

Each step is an ordinary player action, so all systems run once per step (see [architecture.md](architecture.md)).

## Interrupts

| Condition | Detected |
|-----------|----------|
| Next tile became blocked by terrain or an entity | Before the step, in `AutoPathController.runStep` |
| Active entity died | After the step |
| Entity is not on the expected tile (bump attack, teleport) | After the step |
| Any enemy is visible to the player | After the step, via `getVisibleEnemyIds()` |
| The player takes damage | `DamageTaken` listener in `Game.attachWorldListeners` |
| Any keypress | Start of `handleInput` |
| Descend, quit to menu, loading a save, dev floor jump | `handleDescend`, `quitToMenu`, `loadFromState`, `devJumpToFloor` |
| Adjacent-tile click | `main.tsx` cancels before submitting the single action |

When an enemy is already visible at click time, the path is planned normally and exactly one step runs before the visibility check cancels it: "one step toward the click, then stop".

## Path overlay

Remaining waypoints are published to the `autoPathOverlay` signal (`src/ui/store.ts`). `BaseRenderer.renderPathOverlay` fills each in-viewport waypoint with a translucent blue; the overlay clears when the path completes or is cancelled. Entering targeting mode also clears it.
