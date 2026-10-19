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

Helpers: `getBlockingAt`, `getItemsAt`, `getGoldAt` and `isOccupied` read the spatial index and skip `dead` entities where it matters; `ensureCameraEntity` creates the camera entity if none exists; `transferPlayer` copies the hero, inventory and equipped items into a new world and restores the player tags (it throws if one of those ids is already live there); `World.fromJSON` and `toJSON` serialize through the registered defs ([save-load.md](save-load.md)).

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

`Game` ([`src/game/game.ts`](../../src/game/game.ts)) owns the session: the current `World` and `GameMap`, the message log, the renderers and the session-level `EventBus<GameEvent>`. The event bus belongs to `Game`, not to `World`, so listener registrations survive world swaps.

`TurnPipeline` ([`src/game/turn-pipeline.ts`](../../src/game/turn-pipeline.ts)) owns the tick machinery: the `Scheduler`, a `ManualTickSource`, the engine `TickRunner`, the `SceneTransitionQueue` and the turn counters (`turnNumber`, `gameSeconds`). `Game.runTurn(action)` runs one tick through `pipeline.run(action)`; it is called after a keyboard action, an auto-path step, or any UI-submitted action, so no system runs without a player action. Tests build the same pipeline with `createTurnHarness` (`runTestTurn`, [`src/test/helpers.ts`](../../src/test/helpers.ts)).

Registered systems, in order (`TURN_SYSTEMS`, declared with `runAfter`):

| # | System | File | Does |
|---|--------|------|------|
| 1 | PlayerAction | `src/systems/player-action.ts` | Consumes `ctx.pendingAction`: world actions go to the action executor and set `ctx.turnSpent` when the result is `'ok'`; UI actions (`reorderInventory`, `toggleRenderer`, `examine`) are handled locally and never spend the turn |
| 2 | FOV | `src/systems/fov.ts` | Recomputes shadowcast visibility for every `(Position, Vision)` entity whose position, range or map size changed. Runs before AI, so monsters see the cell the player just stepped into |
| 3 | AI | `src/systems/ai.ts` | Runs `processAI` for every living non-player entity with an `AI`; only when `turnSpent`, the game is `playing` and the hero is alive. Collects the ids first and stops as soon as the hero dies |
| 4 | Regen | `src/systems/regen.ts` | Passive HP and MP regeneration; only when `turnSpent` |
| 5 | CameraFollow | `src/systems/camera.ts` | Centers the camera entity on the `CameraTargetTag` entity |
| 6 | Render | `src/systems/render.ts` | `ctx.renderer.render(world, map)` |

A rejected world action (wall bump, `>` off stairs, invalid throw, overloaded move, missing component) returns something other than `'ok'`: AI and Regen are skipped and the turn counters stay put. FOV, CameraFollow and Render still run, and so does a tick with no action (new game, test room).

`TurnContext` ([`src/types/system.ts`](../../src/types/system.ts)) is rebuilt by `contextFactory` at the start of each tick; it carries `world`, `map`, `log`, `events`, `renderer`, `playerId`, `activeEntityId`, `pendingAction`, `turnSpent`, `dungeonLevel`, `gameState`, `rng` and `requestDescend`.

`ctx.rng` is `turnRng(worldSeed, turnNumber)`, built in `Game.buildContext` ([seed.ts](../../src/mechanics/seed.ts)). Player action and AI draw from it in scheduler order, and the action executor, `processAI`, combat and throws take it as a required `rng`. Saves happen between ticks, so `worldSeed` and `turnNumber` are the whole RNG state of a run and nothing extra is saved. A rejected action does not advance `turnNumber`, so the next tick reuses its stream. See [map-generation.md](map-generation.md#rng-and-reproducibility) for the full seed tree.

Tick order in `TickRunner`:

1. `contextFactory`: `Game` builds the context (syncing elapsed time); the pipeline sets `pendingAction`, resets `turnSpent` to `false` and sets the log's turn to `turnNumber + 1`.
2. Scheduler runs the systems.
3. `onBeforeFlush`: when `turnSpent`, the pipeline increments `turnNumber` and advances `gameSeconds`; it then emits `TickCompleted` so it drains in the same flush as the systems' events.
4. The event bus flushes: handlers run (combat log, UI sync, auto-path hooks, auto-save requests).
5. `onTickComplete`: reads whether the hero is dead. A dead hero drops the queued transition; otherwise the transition is applied. The pipeline returns a `TurnOutcome` (`playerDied`, `transitioned`, `saveDue`, `turnSpent`).

`Game.runTurn` then acts on the outcome: after a transition it runs `refreshAfterTransition`; it renders the minimap; if `playerDied` it runs `handlePlayerDeath`; otherwise, if `saveDue`, it starts an auto-save. `saveDue` is true when an auto-save was requested during the tick (kill or pickup events call `pipeline.requestAutoSave()`) or a transition applied, and the hero is alive; any number of requests in one tick yield one save.

### Level transitions

Descending is deferred so a tick stays atomic. The `descend` action calls `ctx.requestDescend()`, which cancels any auto-path and does `transitions.replace(() => this.applyDescend())` on the pipeline's `SceneTransitionQueue`. The tick finishes and renders on the old level. In `onTickComplete`, `transitions.applyNext()` runs `applyDescend` unless the hero died in that tick. The dev floor jump uses the same queue.

`applyDescend` calls `Game.generateLevel(level)` inside `tryGenerateLevel`. `generateLevel` calls `buildFloor(level, worldSeed, { from, playerId })` ([`src/game/floor.ts`](../../src/game/floor.ts)), which builds the floor in a fresh `World`:

1. Select the theme from the floor schedule.
2. `transferPlayer` first: it claims the hero, inventory and equipment ids in the new world before anything else is allocated, so population cannot reuse a carried id. It throws if a carried id is already live in the target world.
3. Delete the hero's old-floor `Position`, then `ensureCameraEntity`.
4. `generateDungeon` with `floorSeed(worldSeed, level)` (map generation and population via [map-generation.md](map-generation.md)).
5. Place the hero at the spawn cell with `Position` and a fresh `Vision`.

`generateLevel` assigns `world`, `map` and `dungeonLevel` only after `buildFloor` returns, and `buildFloor` never modifies the source world. If generation throws, `tryGenerateLevel` logs the error and "The way down is blocked.", and the game continues on the current floor without `LevelChanged`. On success `applyDescend` logs the descent, emits and flushes `LevelChanged`, and `refreshAfterTransition` runs FOV, CameraFollow and Render on the new world so the first frame is correct. The auto-save follows from the outcome's `saveDue`.

## Events

Events are typed in [`src/types/events.ts`](../../src/types/events.ts) (`GameEvent`); fields are in that file.

| Event | Emitted by | Consumed by |
|-------|-----------|-------------|
| `EntityMoved` | `moveEntity` in the action executor | none yet |
| `DamageTaken`, `AttackMissed` | `src/mechanics/combat.ts`, thrown and ranged resolution in the action executor | Combat log; `Game` cancels auto-path when the hero is hit |
| `EntityDied` | `killEntity` in `src/mechanics/combat.ts` | Combat log; `Game` counts kills and requests an auto-save; `registerInspectListeners` closes the creature's inspect panel |
| `ExperienceGained`, `EntityLeveledUp` | `src/mechanics/progression.ts` | Combat log |
| `ItemPickedUp` | `pickup` in the action executor | Combat log; `Game` requests an auto-save; `registerInspectListeners` closes the item's panel |
| `GoldPickedUp` | `pickup` in the action executor | Combat log |
| `ItemUsed` | `activateItem` in the action executor | Combat log |
| `ItemThrown` | `throwItem` and `rangedAttack` in the action executor | none yet |
| `LevelChanged` | `Game.applyDescend`, dev floor jump | Combat log; `registerInspectListeners` closes every inspect panel, because entity ids are recycled across floors |
| `TickCompleted` | `TurnPipeline` in `onBeforeFlush`, every tick (`turnNumber`, `turnSpent`) | `registerUiSyncListeners` (`src/ui/ui-sync-listener.ts`): refreshes the `playerStatus` and log signals (and the dev power overlay), also after a rejected action; `registerInspectListeners` (`src/ui/inspect.ts`) re-reads every open creature inspect panel |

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
