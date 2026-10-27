# Auto-Path

Click-to-move walks the player along a computed path, one step per turn, with a short animated delay between steps. Auto-explore (`o`) uses the same walker to cross the floor until everything reachable is seen. The A* search itself is the engine module `@pierre/ecs/modules/pathfinding` (grid-agnostic, documented in that module's README in the engine repo).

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
| `ignoreItem(itemId)` | Marks a ground item so explore never picks it up on this floor |
| `startExplore()` | Starts an explore walk (see [Auto-explore](#auto-explore)). Returns `false` and takes no turn when the game is not `playing`, an enemy is in view, or nothing is left to explore |
| `runStep()` (private) | Validates the next tile, submits one `move` action through the host's `runTurn`, checks the interrupts below, schedules the next step |
| `cancel()` | Clears the path, the explore walk, the pending timeout and the overlay; safe when idle |
| `isActive` | True while waypoints remain or an explore walk is running |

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

## Auto-explore

Pressing `o` (`Game.handleInput`, after the keypress cancel, so a second `o` restarts the walk) calls `AutoPathController.startExplore`. It refuses, with a log line and no turn, when an enemy is in view ("Cannot explore: an enemy is in view.") or when no reachable frontier or item to pick up is left ("Nothing left to explore."; it does not walk to the stairs).

`findExploreTarget` ([`src/mechanics/explore-target.ts`](../../src/mechanics/explore-target.ts), pure) runs one Dijkstra pass from the player over in-bounds, passable, explored tiles that do not damage on entry (lava), with the engine's 2 cardinal / 3 diagonal costs. A frontier is such a tile with an unexplored 8-neighbour; exploration is read from the player's `Vision`, not from `GameMap`. Ties at equal cost go to the target whose first step best continues the last direction, then the lowest `y`, then `x`, so results are deterministic. Ground items to visit (positions passed in) win over any frontier, however far. The search returns the target, its kind (`item` or `frontier`) and its path, or `null` when everything is cut off.

The controller then walks that path like a click path, with the same per-step interrupts. After each step it keeps the path while the target is still a frontier, and re-plans once the target is reached or the step's field of view revealed it, so it never swaps between near-equal targets. A target that is reached and is still a frontier (nothing new appeared) is added to a skip set for the rest of the floor, which makes every walk end. The skip set is kept across cancels and reset when the map object changes (new floor, load); it is not saved.

### Auto-loot

Before each plan, and after each step, ground items and gold on currently visible tiles join a per-floor seen set; only seen things are walked to. An item is worth walking to when carried weight plus its weight stays at or under carry capacity (`getCarryCapacity` in `src/mechanics/weight.ts`, so a snug fit is taken); gold weighs nothing and is always taken. An item that does not fit is ignored for the floor and logged once ("You leave the X: too heavy."). A newly seen fitting item makes a frontier walk re-plan, so the item is fetched first.

On an item target's tile the controller submits one `pickup` turn per item (gold first), stopping on death or an enemy in view after each. An item still on the floor after its pickup turn was refused and is ignored for the floor, which keeps the loop finite. `dropItem` emits `ItemDropped`; `Game` forwards the player's drops to `AutoPathController.ignoreItem`, so shedding weight is never undone. Thrown items emit only `ItemThrown` and are picked up again like any other item. The seen and ignored sets follow the skip set's lifetime (kept across cancels, reset on a new map object, not saved), so a load can stop explore once more on an item already seen. Items seen before `o` was pressed and no longer in view are not remembered.

## Path overlay

Remaining waypoints are published to the `autoPathOverlay` signal (`src/ui/store.ts`). `BaseRenderer.renderPathOverlay` fills each in-viewport waypoint with a translucent blue; the overlay clears when the path completes or is cancelled. Entering targeting mode also clears it.
