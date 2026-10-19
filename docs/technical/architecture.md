# Architecture

How the game is assembled on top of the ECS engine `@pierre/ecs`. The engine is a sibling repository installed via `file:`; its primitives (world, stores, queries, scheduler, event bus, tick runner, spatial index) are documented there, starting from [the engine README](../../../Entity-Cornponent-System-Engine/README.md). Engine code is never edited from this repository. Rendering and UI are in [rendering.md](rendering.md); why turns are input-gated is in [../decisions.md](../decisions.md).

## World

`World extends EcsWorld` ([`src/game/world.ts`](../../src/game/world.ts)). The constructor registers every game component and tag, exposes each as a typed `readonly` field, and enables the position index (`HashGrid2D`) on `PositionDef`. Component shapes live next to their `ComponentDef` in [`src/components/`](../../src/components/); this page does not copy them.

| Field | Kind | Holds |
|-------|------|-------|
| `positions` | component | Grid position (engine `PositionDef`) |
| `renderables` | component | Glyph, colors, name, sprite keys |
| `fighters` | component | Attributes, HP/MP, level, XP, gold, race and class ids |
| `ais` | component | Monster behavior settings |
| `goldDrops` | component | Gold pile amount |
| `itemInfos` | component | Universal item marker (category, weight, description) |
| `itemEffects` | component | Consumable use effect |
| `equippables` | component | Slot and weapon / armor / shield stats ([`equipment.ts`](../../src/components/equipment.ts)) |
| `inventories` | component | Carried item ids |
| `equipments` | component | Slot to equipped item id |
| `cameras` | component | Viewport and position (engine `CameraDef`) |
| `visions` | component | Per-perceiver `visible` / `explored` byte arrays |
| `players`, `blockers`, `dead` | tag | Hero, movement blockers, killed entities |
| `playerControlled`, `activeTurn` | tag | Input-capable entities, the one acting now |
| `cameraTag`, `cameraTarget` | tag | The camera entity, the entity it centers on |

Helpers: `getBlockingAt`, `getItemsAt`, `getGoldAt` and `isOccupied` read the spatial index and skip `dead` entities where it matters; `ensureCameraEntity` creates the camera entity if none exists; `transferPlayer` copies the hero, inventory and equipped items into a new world and restores the player tags; `World.fromJSON` and `toJSON` serialize through the registered defs ([save-load.md](save-load.md)).

Positions change through `world.move(PositionDef, id, pos)` only, so the spatial index stays in step. Items taken from the floor have their position deleted; they stay in `itemInfos` / `renderables` and are referenced by the carrier's inventory or equipment.

### Identity tags

| Tag | Cardinality | Used by |
|-----|-------------|---------|
| `PlayerTag` | one | FOV origin for the player, AI chase target, death check, UI panels (`ctx.playerId`) |
| `PlayerControlledTag` | one or more | Entities that can take player input (hero plus any future summons) |
| `ActiveTurnTag` | one | Entity receiving input now; `PlayerAction` acts on it (`ctx.activeEntityId`) |
| `CameraTargetTag` | one | Entity the camera follows |
| `CameraTag` | one | The camera entity |

`TurnCycler` (engine `turn-based` module, built in `Game.makeTurnCycler`) rotates `ActiveTurnTag` and `CameraTargetTag` over the `PlayerControlledTag` set. With a single controlled entity all tags sit on the hero and `activeEntityId === playerId`.

The camera entity carries only `cameras` and `cameraTag`: it has no position and no renderable.

### Invariants

- The hero has position, renderable, fighter, inventory and equipment. Every entity with a map presence has position and renderable; the camera entity is the exception.
- Dead entities keep their position and renderable (they render as corpses) and are filtered out of occupancy and blocker queries.
- Combat code reads derived values through `computeCombatStats` ([`src/mechanics/combat.ts`](../../src/mechanics/combat.ts)); weapon and armor stat shapes are in [`src/components/equipment.ts`](../../src/components/equipment.ts). Combat rules: [../gamedesign/combat.md](../gamedesign/combat.md).

## Entity creation

[`src/game/entity.ts`](../../src/game/entity.ts) wraps `world.spawn(template, overrides)`: `createPlayer`, `spawnEnemy`, `spawnItem`, `spawnGoldDrop`, `equipStartingItems`. Templates come from the builder functions in [`src/content/builders.ts`](../../src/content/builders.ts) (`creature`, `player`, `weapon`, `armor`, `shield`, `consumable`, `materialItem`, ...). Content files hold data only; `src/content/loader.ts` registers it. Race, class and item design: [../gamedesign/race-class.md](../gamedesign/race-class.md), [../gamedesign/items.md](../gamedesign/items.md).

## Turn loop

`Game` ([`src/game/game.ts`](../../src/game/game.ts)) owns the session: the current `World` and `GameMap`, the message log, the renderers, the session-level `EventBus<GameEvent>` and the scheduler. The event bus belongs to `Game`, not to `World`, so listener registrations survive world swaps.

A `TickRunner` (engine) drives a `ManualTickSource`. `Game.runSystems()` fires one tick; it is called after a keyboard action, an auto-path step, or any UI-submitted action, so no system runs without a player action.

Registered systems, in order (declared with `runAfter`, registered in the `Game` constructor):

| # | System | File | Does |
|---|--------|------|------|
| 1 | PlayerAction | `src/systems/player-action.ts` | Consumes `ctx.pendingAction`: world actions go to the action executor, UI actions (`reorderInventory`, `toggleRenderer`, `examine`) are handled locally |
| 2 | AI | `src/systems/ai.ts` | Runs `processAI` for every living non-player entity with an `AI`; skipped when the game is not `playing` or the hero is dead |
| 3 | Regen | `src/systems/regen.ts` | Passive HP and MP regeneration |
| 4 | FOV | `src/systems/fov.ts` | Recomputes shadowcast visibility for every `(Position, Vision)` entity whose position, range or map size changed |
| 5 | CameraFollow | `src/systems/camera.ts` | Centers the camera entity on the `CameraTargetTag` entity |
| 6 | Render | `src/systems/render.ts` | `ctx.renderer.render(world, map)` |

`TurnContext` ([`src/types/system.ts`](../../src/types/system.ts)) is rebuilt by `contextFactory` at the start of each tick; it carries `world`, `map`, `log`, `events`, `renderer`, `playerId`, `activeEntityId`, `pendingAction`, `dungeonLevel`, `gameState` and `requestDescend`.

Tick order in `TickRunner`:

1. `contextFactory`: syncs elapsed time, increments the turn number, advances the game clock, builds the context.
2. Scheduler runs the systems.
3. `onBeforeFlush`: `Game` emits `TurnCompleted` so it drains in the same flush as the systems' events.
4. The event bus flushes: handlers run (combat log, UI sync, auto-path and auto-save hooks).
5. `onTickComplete`: stores back `pendingAction`, applies a queued transition, renders the minimap, checks for hero death.

### Level transitions

Descending is deferred so a tick stays atomic. The `descend` action calls `ctx.requestDescend()`, which cancels any auto-path and does `transitionQueue.replace(() => this.applyDescend())` on a `SceneTransitionQueue`. The tick finishes and renders on the old level. In `onTickComplete`, `transitionQueue.applyNext()` runs `applyDescend`: increment the depth, `generateLevel` (new `World`, `ensureCameraEntity`, map generation and population via [map-generation.md](map-generation.md), `transferPlayer`, fresh `Vision`), log the descent, emit and flush `LevelChanged`, auto-save. `refreshAfterTransition` then runs FOV, CameraFollow and Render on the new world so the first frame is correct. The dev floor jump uses the same queue.

## Events

Events are typed in [`src/types/events.ts`](../../src/types/events.ts) (`GameEvent`); fields are in that file.

| Event | Emitted by | Consumed by |
|-------|-----------|-------------|
| `EntityMoved` | `moveEntity` in the action executor | none yet |
| `DamageTaken`, `AttackMissed` | `src/mechanics/combat.ts`, thrown and ranged resolution in the action executor | Combat log; `Game` cancels auto-path when the hero is hit |
| `EntityDied` | `killEntity` in `src/mechanics/combat.ts` | Combat log; `Game` counts kills, auto-saves, closes inspect panels |
| `ExperienceGained`, `EntityLeveledUp` | `src/mechanics/progression.ts` | Combat log |
| `ItemPickedUp` | `pickup` in the action executor | Combat log; `Game` auto-saves and closes item panels |
| `GoldPickedUp` | `pickup` in the action executor | Combat log |
| `ItemUsed` | `activateItem` in the action executor | Combat log |
| `ItemThrown` | `throwItem` and `rangedAttack` in the action executor | none yet |
| `LevelChanged` | `Game.applyDescend`, dev floor jump | Combat log |
| `TurnCompleted` | `Game` in `onBeforeFlush` | `registerUiSyncListeners` (`src/ui/ui-sync-listener.ts`): refreshes the `playerStatus` and log signals (and the dev power overlay) |

`registerCombatLogListeners` ([`src/game/combat-log-listener.ts`](../../src/game/combat-log-listener.ts)) turns events into `MessageLog` entries. `Game.attachWorldListeners` registers all handlers and detaches the previous set first, so new game, load and descend do not stack duplicates.

## Action executor

[`src/systems/action-executor.ts`](../../src/systems/action-executor.ts) exports `executeWorldAction(ctx, action)`, an entity-agnostic dispatcher for the `WorldAction` union in [`src/types/actions.ts`](../../src/types/actions.ts): `move`, `wait`, `pickup`, `useItem`, `descend`, `equipToSlot`, `moveEquipment`, `unequip`, `dropItem`, `throwItem`, `rangedAttack`. It is component-gated: an action whose required component is missing returns `'missing-component'` instead of throwing. Both `PlayerAction` and the AI call it, so player and monsters share movement, bump-attack and pickup rules. Moving into a blocker resolves a melee attack; moving uses `world.move` and emits `EntityMoved`. Equipment changes that alter max HP or MP preserve the missing amount (`preserveMissingPools`).

## Field of view

`Vision` ([`src/components/vision.ts`](../../src/components/vision.ts)) holds `visible` and `explored` byte arrays indexed `y * width + x`. Only the FOV system writes them, using `computeFieldOfView` from `@pierre/ecs/modules/grid-based`; the radius is `computeCombatStats(...).fovRadius` for fighters. The arrays are reallocated, and `explored` reset, when the map size changes. Renderers, the minimap, auto-path fog gating and visible-enemy checks all read the player's `Vision`.

## Related

- Auto-path and click-to-move: [auto-path.md](auto-path.md).
- Saves: [save-load.md](save-load.md).
- Map generation and population: [map-generation.md](map-generation.md).
- Sprite pack format: [sprite-pack-authoring.md](sprite-pack-authoring.md).
