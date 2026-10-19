# Turn pipeline fixes (M0 group 1)

## Goal

Make one player action a correct, testable turn: a rejected action costs nothing, monsters decide from the field of view the player just walked into, a death ends the turn before any descent or autosave, and a descent never merges carried entities into the new floor or leaves a half-built one. The turn pipeline moves out of `Game` into a unit that tests drive through the real `Scheduler` and `TickRunner` (`runTestTurn`), which replaces the `Game` test-harness plan.

Status: approved, scope included (permadeath autosave race out, dev teleport in, `TurnCompleted` renamed `TickCompleted`, the docs swap is checklist item 1). Not started.

Baseline (before any change): `npm run lint` 0 errors, 1 warning (`react/no-array-index-key`, `src/ui/components/DevPowerBreakdown.tsx:46`); `npm test` 80 files, 878 tests, all passing.

## Scope

In: the `[M0]` backlog entries for the tick-end ordering and death (`src/game/game.ts:146-160`), descent id collision (`src/game/game.ts:422-433`, `src/game/world.ts:132-151`), rejected-action turn cost (`src/systems/player-action.ts:49-58`), FOV before AI (`src/systems/ai.ts:39-44`, `src/systems/fov.ts:66-69`), generation rollback (`src/game/game.ts:196-199`, `:416-445`), and the dev teleport that bypasses `world.move` (`src/game/devtools.ts:280-281`, no roadmap group, same invariant).

Out: the permadeath in-flight autosave race (`src/game/game.ts:636-642`), which the roadmap puts in group 3 (persistence); every other group 2 and 3 entry; the `Game` split (`[pull: auto-explore]`).

## Acceptance criteria

Turn cost

1. WHEN the player's world action returns anything other than `'ok'` (wall bump, `>` off stairs, invalid throw, overloaded move, missing component), THE SYSTEM SHALL skip the AI and Regen systems for that tick and leave `turnNumber` and `gameSeconds` unchanged.
2. WHEN the player's world action returns `'ok'`, THE SYSTEM SHALL run AI and Regen and advance `turnNumber` by 1 and `gameSeconds` by `DEFAULT_TIME_CONFIG.secondsPerTurn`.
3. WHEN a tick runs with no pending action (new game, test room), THE SYSTEM SHALL run FOV, CameraFollow and Render only, and leave the turn counters unchanged.
4. WHEN any tick ends, THE SYSTEM SHALL emit `TickCompleted { turnNumber, turnSpent }`, so the HUD and log refresh after a rejected action too.

Order within a tick

5. THE SYSTEM SHALL run systems in the order PlayerAction, FOV, AI, Regen, CameraFollow, Render, with each dependency declared through `runAfter`.
6. WHEN the player steps into a cell from which a monster is visible, THE SYSTEM SHALL let that monster see and act on the player in the same tick.
7. THE SYSTEM SHALL declare `VisionDef` in FOV's `writes` and AI's `reads`, and building the scheduler SHALL produce no `[ecs/scheduler]` DEV warning.

Death

8. WHEN the player dies during a tick in which a descent (or dev floor jump) was queued, THE SYSTEM SHALL drop the queued transition, stay on the current floor and enter the death state.
9. WHEN the player dies during the AI pass, THE SYSTEM SHALL not throw (DEV included), SHALL stop the AI pass so remaining monsters do not act on the corpse, and SHALL enter the death state.
10. IF the player is dead at the end of a tick, THEN THE SYSTEM SHALL not autosave, including saves requested by kill or pickup events earlier in that tick.
11. WHEN the player is alive at the end of a tick in which an autosave was requested or a floor transition applied, THE SYSTEM SHALL autosave once.

Descent

12. WHEN the player descends, THE SYSTEM SHALL claim the player, inventory and equipment ids in the new world before the camera and population, so no populated entity shares an id with a carried one.
13. IF a carried id is already live in the target world, THEN `World.transferPlayer` SHALL throw instead of merging.
14. WHEN the player arrives on a new floor, THE SYSTEM SHALL index the player in the spatial index at the spawn cell only.
15. IF floor generation throws, THEN THE SYSTEM SHALL keep the current world, map and `dungeonLevel`, log that the way down failed, and leave the game playable.
16. WHEN 100 simulated runs descend from floor 1 to floor 8 (picking up an item on each floor), THE SYSTEM SHALL complete without a throw, and after every descent the carried ids, the player tags and the spatial index SHALL be consistent (details in the checklist).

Dev teleport

17. WHEN the dev teleport moves the player, THE SYSTEM SHALL use `world.move`, so `world.spatial` finds the player at the destination and not at the origin.

## Design

### Turn pipeline (`src/game/turn-pipeline.ts`)

A class that owns the tick machinery now spread through the `Game` constructor (`src/game/game.ts:118-163`): the `Scheduler<TurnContext>`, a `ManualTickSource`, the `TickRunner`, the `SceneTransitionQueue`, and the turn counters.

```ts
export const TURN_SYSTEMS: readonly System[] = [playerActionSystem, fovSystem, aiSystem, regenSystem, cameraFollowSystem, renderSystem];

export interface TurnOutcome {
  playerDied: boolean;
  /** An autosave was requested this tick or a transition applied, and the player is alive. */
  saveDue: boolean;
  /** A queued transition was applied; never true when the player died. */
  transitioned: boolean;
  turnSpent: boolean;
}

export interface TurnPipelineOptions {
  /** Called once per tick. The pipeline sets `pendingAction`, `turnSpent` and `log.turn` on the result. */
  buildContext: () => TurnContext;
  /** Read at the tick boundary, because a transition swaps the world. */
  getWorld: () => World;
  systems?: readonly System[]; // defaults to TURN_SYSTEMS
}

export class TurnPipeline {
  gameSeconds = 0;
  readonly transitions = new SceneTransitionQueue();
  turnNumber = 0;
  constructor(options: TurnPipelineOptions);
  requestAutoSave(): void;
  /** Runs one tick and returns what happened. Rethrows a system error after the runner's flush. */
  run(action: ActionType | null): TurnOutcome;
}
```

Tick hooks:

- `contextFactory`: `ctx = buildContext()`, `ctx.pendingAction = action`, `ctx.turnSpent = false`, `ctx.log.turn = turnNumber + 1`. Messages from a rejected action therefore carry the upcoming turn number; accepted, since that turn has not happened yet either.
- `onBeforeFlush`: if `ctx.turnSpent`, increment `turnNumber` and `gameSeconds`; then emit `TickCompleted { turnNumber, turnSpent }`.
- `onTickComplete`: `playerDied = getWorld().dead.has(ctx.playerId)`. If dead, `transitions.clear()`; else `transitioned = transitions.applyNext()`. `saveDue = !playerDied && (autoSaveRequested || transitioned)`, then reset the request flag. Store the outcome for `run` to return.

`TurnContext` (`src/types/system.ts:23-38`) gains `turnSpent: boolean`. `playerActionSystem` sets it to `executeWorldAction(...) === 'ok'`; UI actions handled in the system (`reorderInventory`, `toggleRenderer`, `examine`) leave it false. AI and Regen get `runIf: ctx => ctx.turnSpent`.

System order: FOV `runAfter: ['PlayerAction']`, `writes: [VisionDef]`; AI `runAfter: ['FOV']`, `reads` adds `VisionDef`; Regen `runAfter: ['AI']` (unchanged); CameraFollow `runAfter: ['Regen']`; Render `runAfter: ['CameraFollow']`. The player's visible set depends only on the player's position, the map and stats, none of which AI or Regen change, so one FOV pass before AI is enough for both AI decisions and the render.

`TurnCompleted` is renamed `TickCompleted` everywhere (`src/types/events.ts:104-106`, `src/ui/ui-sync-listener.ts:236`, its tests) with the added `turnSpent` field. The UI sync keeps listening to every tick; a future per-turn listener checks `turnSpent`.

### AI pass and death

`aiSystem.run` (`src/systems/ai.ts:163-176`) collects the matching ids into an array before acting (the engine's archetype index throws in DEV on a structural change during iteration, and `killEntity` adds `DeadTag`, a store the query filters on), then processes them in order and breaks as soon as `ctx.world.dead.has(ctx.playerId)`.

### `Game` changes

- The constructor builds a `TurnPipeline` with `buildContext: () => { this.syncElapsedTime(); return this.buildContext(); }` and `getWorld: () => this.world`. `Game.systems`, `tickRunner`, `tickSource`, `transitionQueue`, `pendingAction`, `turnNumber`, `gameSeconds` and `addSystem` go; the counters are read and written through the pipeline (save, load, new game, test room, UI sync context, `buildPlayerStatus` calls).
- `runSystems()` becomes `runTurn(action: ActionType | null)`: run the pipeline; if `transitioned`, `refreshAfterTransition()`; `renderMinimap()`; if `playerDied`, `handlePlayerDeath()` and return; if `saveDue`, `void this.tryAutoSave()`. The DEV `gameState` divergence warning moves here. Every `this.pendingAction = x; this.runSystems()` call site becomes `this.runTurn(x)`.
- The `EntityDied` and `ItemPickedUp` listeners call `this.pipeline.requestAutoSave()` instead of `tryAutoSave()`. `applyDescend` and `applyJumpToFloor` no longer save; the transition's `saveDue` does.
- `tryAutoSave` also returns early when the player is dead (serialization is synchronous, `src/persistence/save-slots.ts:108-113`, so this guards the interval and `beforeunload` paths).

### Floor building (`src/game/floor.ts`)

```ts
export interface CarriedPlayer { from: World; playerId: EntityId }
export interface Floor { map: GameMap; spawn: Position; theme: Theme; world: World }
/** Generates `level` into a fresh World. Throws if generation fails; `carried.from` is never modified. */
export function buildFloor(level: number, carried?: CarriedPlayer): Floor;
```

Steps: select the theme; `new World()`; if carried, `transferPlayer` first, then delete the player's `Position` (the old floor's coordinates would otherwise block or attract population on the new map); `ensureCameraEntity()`; `generateDungeon(theme, level, world)`; if carried, set `Position` at spawn and a fresh `Vision`. Transferring into an empty world means every claim takes a free index, and later allocations take the remaining free ones.

`World.transferPlayer` gathers the inventory and equipment ids from `from` (not from `this`), throws if the player or any of them `isAlive` in `this`, then transfers and adds the tags as now.

`Game.generateLevel(level)` calls `buildFloor`, creates the player for a new game (as `src/game/game.ts:435-442` does now), and only then assigns `world`, `map`, `theme` and `dungeonLevel`. `applyDescend` and `applyJumpToFloor` call it inside `try`; on failure they `console.error` the error, log "The way down is blocked." (category `system`, importance `important`) and return without `LevelChanged`. Nothing is assigned before `buildFloor` returns, so the rollback needs no undo; it is covered by the `buildFloor` purity test, not by a `Game` test.

### Test harness (`src/test/helpers.ts`)

```ts
export interface TurnHarness {
  dungeonLevel: number;
  readonly events: EventBus<GameEvent>;
  readonly log: MessageLog;
  map: GameMap;
  readonly pipeline: TurnPipeline;
  world: World;
  runTestTurn: (action: ActionType | null) => TurnOutcome;
}
export function createTurnHarness(options: { world: World; map: GameMap; playerId: EntityId; dungeonLevel?: number }): TurnHarness;
```

It builds a real `TurnPipeline` with `TURN_SYSTEMS`, `createMockRenderer()`, `gameState: 'playing'`, and a `requestDescend` that queues `buildFloor(dungeonLevel + 1, { from: world, playerId })` and swaps `world`, `map` and `dungeonLevel` when applied. Combat rolls use `Math.random`; tests that need a sure hit or kill stub it with `vi.spyOn(Math, 'random')`.

This replaces `docs/plans/game-test-harness.md`: instead of instantiating `Game`, the logic worth testing leaves `Game`. Its remaining wishes (auto-path orchestration, state machine transitions, save-load round trip on a real `World`) go to the existing `Game` has no tests backlog line.

### Failure modes and edge cases

- A system throws mid-tick: the runner still flushes, `run` rethrows, the outcome is not produced; as today, no transition is applied.
- A transition queued outside a tick (dev floor jump from the panel) is applied at the end of the next tick, as today.
- A failed descent still reports `transitioned: true`; `refreshAfterTransition` and the autosave then run on the unchanged floor, which is harmless.
- Auto-path: a rejected step leaves the player in place, which the existing position check already cancels (`src/game/game.ts:921-926`).

## Checklist

- [ ] **Docs swap.** Delete `docs/plans/game-test-harness.md`; point the roadmap M0 group 1 link at this plan; extend the backlog line "`Game` has no tests, and no save-load round trip runs on a real `World`" with "auto-path orchestration and state machine transitions". Verify: `npm test` (`scripts/docs.test.ts` checks links).
- [ ] **Pipeline and harness.** Create `src/game/turn-pipeline.ts` and `createTurnHarness` as designed, with the current behaviour (no `turnSpent` gating, current system order) so the regression tests below fail for the right reason. Add `turnSpent` to `TurnContext` and default it to `false` in `createTestContext`. Verify: a `wait` through `runTestTurn` advances `turnNumber`.
- [ ] **Failing regression tests** in `src/game/turn-pipeline.test.ts`, one per criterion: wall bump and `>` off stairs (1); `wait` (2); no-action tick (3); `TickCompleted` on a rejected action (4); scheduler build without warnings (7); monster in view after the player's step acts the same tick (6); death on the descent turn: `playerDied`, not `transitioned`, `harness.world` unchanged, queue empty (8); two adjacent monsters, the first kills: no throw, the second does not attack (9); `requestAutoSave` from an `EntityDied` listener in a tick where the player dies gives `saveDue: false`, alive gives `true` (10, 11). In `src/game/floor.test.ts`: a player at index 1 with two carried items descends, and the new world's entity at each carried id has no `AI`, the player has `PlayerTag`, items have `ItemInfo` and no `Position` (12); `transferPlayer` into a world where the id is live throws (13); `world.spatial.findAt` returns the player at spawn and nowhere else (14); `generateDungeon` mocked to throw leaves `from` unchanged (15). Verify: these tests fail before the fixes.
- [ ] **Turn cost.** `playerActionSystem` sets `turnSpent`; `runIf` on AI and Regen; counters move to `onBeforeFlush`; rename `TurnCompleted` to `TickCompleted` with `turnSpent`. Verify: criteria 1 to 4 tests pass.
- [ ] **System order.** Reorder `runAfter`, declare `VisionDef` in FOV writes and AI reads. Verify: criteria 5 to 7 tests pass; existing `fov.test.ts`, `ai.test.ts`, `camera.test.ts` pass.
- [ ] **Death.** AI pass snapshots ids and breaks on player death; `onTickComplete` checks death before the transition; auto-save requests and `saveDue`. Verify: criteria 8 to 11 tests pass.
- [ ] **Floor building.** `src/game/floor.ts`, `transferPlayer` assertion and id gathering from `from`. Verify: criteria 12 to 15 tests pass.
- [ ] **Game wiring.** Replace the tick machinery in `Game` with the pipeline (`runTurn`, counters through the pipeline, listeners call `requestAutoSave`, `generateLevel(level)` commits after `buildFloor`, descent and floor jump catch failures, `tryAutoSave` dead-player guard). Verify: `npm run build` (type check) and the full suite.
- [ ] **Simulation test.** `src/game/descent.sim.test.ts`: per run, floor 1 via `buildFloor(1)` plus `createPlayer` and `equipStartingItems`; for floors 2 to 8, move one floor item into the inventory (delete its `Position`, push its id), then `buildFloor(level, { from, playerId })`. After each descent assert: `players` holds exactly the player; the player has no `AI` and is not `dead`; every inventory and equipment id is alive, has `ItemInfo` and no `Position`; no `AI` entity id is a carried id; every positioned entity is found by `world.spatial` at its position. Runs default to 10 (about 1.5 s); `SIM_RUNS` overrides (100 runs take about 12 s). Verify: `$env:SIM_RUNS=100; npx vitest run src/game/descent.sim.test.ts` passes (criterion 16).
- [ ] **Dev teleport.** `src/game/devtools.ts:280-281` uses `world.move(PositionDef, ...)`; add a test that the spatial index follows. Verify: criterion 17 test passes.
- [ ] **Docs.** `AGENTS.md`: the turn order invariant (new order, AI and Regen run only on a spent turn) and the `SIM_RUNS` command. `docs/technical/architecture.md`: systems table and order, `TurnContext` fields, tick order (pipeline hooks, death before transition, `saveDue`), level transitions (`buildFloor`, transfer first, rollback), events table (`TickCompleted`, autosave requests). `docs/technical/save-load.md:33`: autosave triggers are coalesced at tick end and skipped on death. `docs/backlog.md`: delete the six fixed `[M0]` entries. Verify: `npm test` (link check) and a read-through for past-tense wording.
- [ ] **Final verification.** `npm run lint` (no new warnings beyond the baseline one), `npm run build`, `npm test`, the 100-run simulation. Peer review against these criteria.

## Needs the user's testing (after implementation)

Automated tests cover every criterion. A browser smoke check (new game, a few turns, one descent) runs before hand-off. What remains for the user is feel, in one short play session: bump a wall next to a visible monster (it does not move, the turn counter does not change), descend with low HP next to a monster, and descend a few floors with a full inventory. Exact steps go in the final report.
