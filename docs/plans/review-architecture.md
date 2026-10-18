# Review 2: Architecture

Baseline at review time: `npx tsc --noEmit` clean, `npx vitest run` 877/877 passing (79 files). "Probe" below means a throwaway Vitest file run from outside the repo against the real modules; its outline is given so the scenario can be turned into a regression test.

## Summary

The engine is used well where it was adopted (spatial index, change-filtered FOV query, pathfinding, FOV, save storage, scene transition, follow camera), and there are no runtime import cycles. The weak points are the turn pipeline and the orchestrator:

1. **Blocking:** in DEV builds a monster killing the player throws inside the AI query loop (engine structural-change guard), so the death flow breaks on the most common way a run ends (probe confirmed).
2. **The turn pipeline has hidden rules:** AI decides from the previous tick's FOV, and a rejected action (bump a wall, `>` off stairs) still gives every monster a turn (both confirmed by probe). Neither shape can carry the idea box's speed/AP system.
3. **Rules are re-implemented per call site:** damage resolution is written three times, item effects twice, action validation in both UI and executor, base-vs-effective stats are chosen by hand (a potion can heal −1 HP, probe confirmed). `Game` (1261 lines) is the matching problem at the orchestration level.

## Findings

### 1. Player death inside the AI loop throws in DEV

- **Severity:** blocking
- **Where:** `src/systems/ai.ts:172-174`, `src/mechanics/combat.ts:401-403`, engine `src/archetype-index.ts:91-93`
- **What:** `aiSystem` iterates `world.query(AIDef)…` and calls `processAI`, which can bump-attack the player; `killEntity` then does `world.dead.add` / `world.blockers.delete`, a structural change. The engine's query guard is world-wide (`iterationDepth > 0`) and throws in DEV on any structural change during iteration (`world.md`, "Do not mutate a store's structure … while iterating").
- **Scenario (probe, ran):** world with a player at 1 HP and two adjacent `basic` AI monsters, `Math.random` mocked to 0, call `aiSystem.run(ctx)` → throws `Structural change during query iteration…` after `dead` was already added. In the game the throw escapes `TickRunner.handleTick` (engine `src/tick-runner.ts:86-96`): the `finally` flushes, but `onTickComplete` is skipped, so `handlePlayerDeath` (`src/game/game.ts:158-160`) does not run on that tick and FOV/Regen/Render are skipped (consequence inferred from code, not run in the browser).
- **Direction:** iterate a snapshot in the AI system (`query.run()`), or make death a deferred command (`queueAddTag`/`queueRemove`, flushed at tick end) since `killEntity` is reachable from any loop. Add a pipeline-level test (finding 9).
- **Effort:** S

### 2. AI decides from the previous tick's field of view

- **Severity:** important
- **Where:** `src/systems/ai.ts:39-44` (reads `world.visions.get(playerId)`), `src/systems/ai.ts:165-167`, `src/systems/fov.ts:66-69`, `src/systems/regen.ts:11-12`
- **What:** order is PlayerAction → AI → Regen → FOV. AI's "can the monster see the player" check reads the player's `Vision`, which FOV recomputes only after AI. AI declares `reads: [AIDef, PositionDef, FighterDef]` (no `VisionDef`) and FOV declares `VisionDef` only as a read, never a write, so the engine's DEV access-ordering check (`scheduler.md`, "Declared Component Access") has nothing to flag.
- **Scenario (probe, ran):** player at (2,2) with a Vision left over from a tick where the goblin at (9,2) was out of view; player moves right. Real order: goblin stays at (9,2). FOV before AI: goblin steps to (8,2). Every time the player walks into view, monsters lose a turn.
- **Direction:** decide the perception model first (finding 10). Short term: run FOV (or a cheap LOS check) after PlayerAction and before AI, and declare `VisionDef` in FOV `writes` / AI `reads` so the DEV check guards it.
- **Effort:** S

### 3. Every input is a full world turn, even when the action is rejected

- **Severity:** important
- **Where:** `src/systems/player-action.ts:49-58` (drops the `ActionResult`), `src/systems/ai.ts:168-175`, `src/game/game.ts:133-139` (turn and game-time counters advance in `contextFactory`), `src/game/game.ts:187-194`
- **What:** `executeWorldAction` returns `'ok' | 'invalid' | 'blocked' | 'missing-component'`, but the player system ignores it and AI, Regen, turn counter and game clock always run. The turn model is "one input = one round of every actor"; `advanceTurn()` / `allControlledEntitiesActed()` (multi-actor round robin through `TurnCycler`) are public but never called, so the multi-actor design is half-wired.
- **Scenario (probe, ran):** player not on stairs presses `>`: log "There are no stairs here.", and the visible goblin still advances one tile. Bumping a wall (`'blocked'`) or "too far to throw" (`'invalid'`) behave the same, so a mis-click costs a turn.
- **Direction:** short term, only advance the world when the action was accepted (action returns result plus cost). For the idea box's speed/AP system, replace the round with an energy queue (each actor acts when its next-action time comes; the loop pauses on the player). Keep it in the game until a second consumer exists (engine `docs/extending-the-engine.md`); the engine's `turn-based` module only offers round robin today.
- **Effort:** S (gate on result), L (AP model)

### 4. `Game` is seven components in one class, with drifting copies of the same sequences

- **Severity:** important
- **Where:** `src/game/game.ts` (1261 lines)
- **What:** it owns the run lifecycle, level generation and transitions, the tick loop, keyboard input, auto-path stepping, autosave timers, renderer and minimap hosting, sprite-pack loading, character registry calls and every UI signal write. Copies have already drifted:
  - Four reset sequences: `startNewGame` `:1044-1064`, `startTestRoom` `:1077-1094`, `loadFromState` `:679-699`, `quitToMenu` `:794-803`.
  - Floor change (`applyDescend` `:196-210`, `generateLevel` `:416-445`) has no UI reset at all.
  - `playerStatus` is rebuilt in four places (`:710`, `:822`, `:1144`, `src/ui/ui-sync-listener.ts:238`).
  - `state` is duplicated by the `gameState` signal and written in pairs in seven places, with a DEV divergence guard (`:162-164`) as evidence they drift.
- **Scenario (from code):** examine a goblin on floor 1 (inspect panel opens, keyed by entity id), then descend. The panel stays open with floor-1 data. Ids restart in the new `World`, so that id now names another entity, and that entity's `EntityDied` closes the panel (`:253-258`).
- **Direction:** split along those seams. Extract `AutoPathController` (`:308-317`, `:849-946`, `:968-973`; also the home of `docs/plans/auto-explore.md`) and `AutoSaveController` (`:80-86`, `:645-652`, `:754-760`, `:1186-1214`) first: both are self-contained. Then one `enterWorld(world, map)` / `resetRun()` path used by new game, test room, load and descend. Then a `UiPresenter` that owns every signal write. Leave a thin `Game` that wires them. Make `Game.state` the only state and derive the signal from it.
- **Effort:** L overall, S per extraction

### 5. No single combat or effect pipeline; base and effective stats are picked by hand

- **Severity:** important
- **Where:**
  - Hit → block → god mode → `DamageTaken` → death is written three times: melee `src/mechanics/combat.ts:306-386`, throw `src/systems/action-executor.ts:516-617`, ranged `src/systems/action-executor.ts:718-783`.
  - The heal effect is written twice: `src/systems/action-executor.ts:318-329` and `:601-616`.
  - Base vs effective stats: throws use base attributes (`:461-462`) while the throw preview uses effective ones (`src/ui/throw-targeting.ts:24-26`, fed by `src/ui/ui-sync-listener.ts:121`). Heals cap at `fighter.maxHp` (`:323`, `:605`) while regen and the UI use `getEffectiveMaxima` (`src/systems/regen.ts:24`).
- **What:** `Fighter` exposes base values under names that read as the real ones (`maxHp`, `attributes`), and nothing forces callers through `getEffectiveAttributes` / `getEffectiveMaxima`.
- **Scenario (probe, ran):** a level-1 player wearing a ring "of Constitution" has an effective max HP of 11 (`fighter.maxHp` 10). At 11/11 they drink a Health Potion: HP drops to 10 and the log says "healing -1 HP". Also from code: with a STR enchantment, the throw overlay allows a range the executor then rejects with "Too far to throw."
- **Direction:** one `applyDamage(...)` and one `applyItemEffect(...)` used by melee, throw, ranged and drink; rename the base fields (`baseMaxHp`, `baseAttributes`) so a base read is visible at the call site. This pipeline is the prerequisite for the idea box's "combat event chain hooks", status effects and enchantment procs.
- **Effort:** M

### 6. Two message channels: direct `log.add` and events

- **Severity:** important
- **Where:** `src/systems/action-executor.ts` (30 `log.add` calls) versus `src/game/combat-log-listener.ts` (event-driven). Duplicates: potion at `action-executor.ts:326` and `combat-log-listener.ts:200`; descend at `game.ts:200` and `combat-log-listener.ts:204`. `MessageLog` lives in `src/ui/` but `types/system.ts:11`, `persistence/save-load.ts:5` and the systems depend on it.
- **What:**
  - Direct messages land immediately; event messages land at the tick-end flush (engine `tick-runner.ts:89-94`), so the order inside one action is wrong, e.g. "You are burdened." (`action-executor.ts:138-140`) before "Picked up X." (event at `:148`).
  - The executor is actor-agnostic but writes player-voice text: "You are too overloaded to move!" (`:53`), "You can't pick up the…" (`:128`).
  - `processAI` defaults to a throwaway log (`src/systems/ai.ts:26`).
- **Scenario:** drinking a potion prints two lines ("P drinks the Health Potion, healing 8 HP." and "Used heal."), and descending prints two. Once monsters use `pickup` (idea box: enemy item pickup), the log shows "You can't pick up the…" for a goblin, including goblins the player cannot see.
- **Direction:** mechanics emit events only; one listener formats text, knowing the actor and whether the player can see it. Move `MessageLog` out of `ui/` (e.g. `src/game/`).
- **Effort:** M

### 7. Adding an item effect or an item property touches many files

- **Severity:** important
- **Where:**
  - A new effect needs a union member (`src/components/item-effect.ts:5`), a deserialize check (`:18`), two executor branches (`src/systems/action-executor.ts:318`, `:604`), a tooltip branch (`src/ui/components/ItemTooltip.tsx:122-126`) and untyped encyclopedia parsing (`src/ui/panels/encyclopedia/ConsumablesTab.tsx:15-22`).
  - A new item property (charges, identified, cursed) needs the DTO built three times (`src/ui/ui-sync-listener.ts:42-67`, `:144-168`, `src/game/game.ts:376-394`) and four overlapping types (`src/ui/store.ts:29`, `:50`, `:202`, `:257`).
- **Scenario:** the idea box's mana potions, scrolls, unidentified items and status effects each go through all of these; an effect only targets "user" or "hit entity", with no notion of targets or durations.
- **Direction:** an effect registry keyed by `type` (`deserialize`, `apply(ctx)`, `describe()`) used by the executor, tooltip and encyclopedia, plus one `buildItemView(world, id)` feeding one item view type.
- **Effort:** M

### 8. Randomness is unseeded and has no owner

- **Severity:** important
- **Where:**
  - `worldSeed` is created and saved (`src/game/game.ts:1061`, `:504`) but never read; generation seeds from `Math.random` (`src/map/game-map.ts:196`).
  - Mechanics call `Math.random` directly (`src/mechanics/combat.ts:232`, `:243`, `:258`, `:264`; `src/mechanics/dice.ts:8`; `src/mechanics/throw.ts:47`, `:56`, `:68`).
  - Two private copies of mulberry32 (`src/map/generation/orchestrator.ts:81`, `src/map/generation/population/placement-context.ts:12`) duplicate the engine's `makeSeededRng` (`modules/rng`).
- **Scenario:** a bad floor ("stairs unreachable on floor 3") cannot be replayed from a save or seed, and combat tests must spy on `Math.random` (3 test files).
- **Direction:** derive per-floor generation seeds from `worldSeed` + depth, and pass a run RNG stream (engine `RandomFn`) through the action and turn contexts. Delete the local PRNG copies.
- **Effort:** M

### 9. The turn pipeline and the orchestrator are untested by construction

- **Severity:** important
- **Where:** no test imports `Game`; its constructor attaches window listeners, intervals and `fetch` (`src/game/game.ts:114-176`), and storage is a top-level-await singleton (`src/persistence/storage-provider.ts:42`). No test runs `aiSystem.run`, `Scheduler` or `TickRunner` (grep); AI tests call `processAI` directly (6 calls in `src/systems/ai.test.ts`).
- **What:** findings 1–3 are exactly the gaps between unit-tested pieces. In `src/test/helpers.ts`, `createTestContext` must fabricate a renderer and a log because `TurnContext` bundles presentation with simulation (`src/types/system.ts:23-38`), and `EntityBuilder` has no equipment, inventory or item helpers, so tests hand-build slot records.
- **Direction:** export the production system list from one place (today it is inline at `game.ts:121-126`) and add a `runTestTurn(world, map, action)` helper that runs the real `Scheduler` through a `ManualTickSource`. `docs/plans/game-test-harness.md` becomes cheap after finding 4's split. Add `equip()` / `carry()` to `EntityBuilder`.
- **Effort:** M

### 10. Monster AI borrows the player's eyes, and behaviours are a closed switch

- **Severity:** important
- **Where:** `src/systems/ai.ts:20-60` (`playerId` is the only possible target; sight reads the player's `Vision`), `src/game/game.ts:444` (only the player gets a `Vision`), `src/components/ai.ts:13-18` and `:27-47` (`allowedActions`, `turnsRemaining` and `'confused'` are persisted but unused; `'confused'` is a no-op branch at `ai.ts:57`)
- **What:** the action executor is actor-agnostic (good: enemy pickup and equip can reuse it), but perception and target choice are hard-wired to "the player, as the player sees it".
- **Scenario:** factions, monster-vs-monster fights, allies, summons and stealth (idea box) all need per-monster perception and arbitrary targets; none fit `processAI(world, events, id, playerId, …)`.
- **Direction:** give AI its own perception (an LOS check from `modules/grid-based`, or a `Vision` on monsters near the player) and a target selector; turn `type` into a behaviour registry (the engine ships `modules/behavior-tree` and `modules/fsm`). Remove the unused fields until a behaviour uses them.
- **Effort:** M

### 11. One world and one map per floor, thrown away on descent

- **Severity:** minor (important once multi-floor navigation starts)
- **Where:** `src/game/game.ts:416-445` (new `World` per floor, old one dropped), `src/persistence/save-load.ts:69-79` (a save holds one world and one map), `src/systems/fov.ts:52` (per-world `WeakMap` because systems outlive worlds)
- **What:** going back upstairs (idea box: multi-floor navigation) needs a store of floors and a save format with N floors. The player-id collision already in `docs/backlog.md` and the FOV `WeakMap` are both symptoms of swapping worlds.
- **Direction:** decide before that feature. Recommended: keep world-per-floor (it fits the engine's `transferEntity`) behind a `FloorStore` (depth → `{ world, map }`) that save/load serializes as a whole, and reserve the player's id in a fresh world before population.
- **Effort:** L

### 12. Presentation passes are run by hand outside the scheduler

- **Severity:** minor
- **Where:** manual system calls at `src/game/game.ts:724`, `:728`, `:729`, `:816`, `:820`, `:821`, `:880`, `:988`; the minimap renders outside the scheduler (`:156`, `:846`); `renderSystem` is part of the simulation tick (`:126`)
- **What:** each refresh path re-creates part of the system order by hand, and they already differ (load and transition run FOV, camera and render; `requestRender` runs render only).
- **Direction:** use the engine scheduler's phases (`scheduler.md`, `phases` and `setPhaseEnabled`), e.g. `['act', 'world', 'perceive', 'present']`; a refresh runs the scheduler with `act`/`world` disabled; the minimap becomes a `present` system.
- **Effort:** S–M

### 13. Rendering decides what the player remembers and reads UI state

- **Severity:** minor
- **Where:**
  - `src/rendering/base-renderer.ts:7-8` imports `ui/store` signals and `ui/targeting.validateTarget`.
  - The "memory" rule lives in `base-renderer.ts:78-80` and is applied by identical loops in `src/rendering/ascii-renderer.ts:54-64` and `src/rendering/tile-renderer.ts:185-195` (the minimap uses a third rule, `src/rendering/minimap-renderer.ts:61-67`).
  - The renderer writes the camera's viewport (`base-renderer.ts:87-89`).
- **What:** remembered tiles show the live state of stationary entities, not what the player last saw.
- **Scenario (inferred):** once monsters pick up items (idea box), a remembered item vanishes from a room the player has not revisited, and an item dropped out of sight appears on the remembered map.
- **Direction:** store last-seen entity glyphs per cell in `Vision`, written by FOV; renderers read `Vision` plus an overlay model passed in, not UI signals.
- **Effort:** M

### 14. `vision.dirty` duplicates engine change detection and is never raised

- **Severity:** minor
- **Where:** `src/components/vision.ts:18`, `:28`, `:77` (deserialized, never serialized at `:87-94`); `src/systems/fov.ts:44`, `:81`
- **What:** `dirty` is true only at creation. Every case where that matters is a fresh `World`, whose first `.changed(world.positions)` pass already reports every entity (`fov.ts:47-51`). Nothing sets it on terrain change.
- **Scenario:** once doors open or terrain is destructible (idea box), the FOV of a player who does not move stays stale.
- **Direction:** drop `dirty`; invalidate through the engine (`world.visions.markChanged(id)` plus a `.changed(world.visions)` filter), or a `GameMap` revision counter compared in FOV.
- **Effort:** S

### 15. Engine camera and input modules are only partly used

- **Severity:** minor
- **Where:**
  - Camera: `viewportW/H` hold tile counts, while the module defines them as screen pixels (engine `modules/camera/README.md`, "Units"). The top-left is hand-computed (`src/rendering/base-renderer.ts:91-94`) instead of `cameraViewRect`, and no limits are set, so `panCamera` (`src/game/game.ts:776-788`) scrolls past the map.
  - Input: keys are split over four listeners and a table (`src/game/game.ts:169` and `:590-609`, `src/ui/input.ts:3-12`, `src/ui/panel-keys.ts:37`, `src/ui/components/ContextMenu.tsx:175`).
- **Direction:** set camera limits from the map size and use the module's transforms. The engine's `createEventInput` with `KeyboardProvider({ emit: 'key' })` gives the single action map that `docs/plans/keybinding-system.md` R1 asks for.
- **Effort:** S each

### 16. `SavedWorldData` is a stale hand-written copy of the world schema

- **Severity:** minor
- **Where:** `src/persistence/save-load.ts:14-32`; cast at `src/game/game.ts:495` (`as unknown as SavedWorldData`)
- **What:** it lists `nextId` (the engine now writes `entities`, see `world.md` `toJSON`) and omits `visions`, `camera` and the `cameraEntity` tag; the double cast hides the mismatch. Every new component adds a field here by hand.
- **Direction:** derive the type from the world (the `World` registrations are the only schema), or type it as the engine's payload.
- **Effort:** S

### 17. A few runtime imports point against the layering

- **Severity:** minor
- **Where:**
  - `src/mechanics/combat.ts:26` imports the entity factory `game/entity`.
  - `src/persistence/settings.ts:5-6` imports `ui/panel-manager` and `ui/store` at runtime.
  - `src/mechanics/combat.ts:25` and `src/systems/action-executor.ts:17` read dev toggles (god mode, three copies).
  - `src/persistence/save-slots.ts:3` types against `Game`.
- **What:** a script over the 179 non-test files found no runtime import cycles, so these are direction problems, not cycles.
- **Direction:** move entity factories next to content builders; make god mode a damage modifier installed by `dev/` (falls out of finding 5); settings persistence returns data and the UI applies it.
- **Effort:** S

### Leads checked, no finding

- `World` typed store fields (`src/game/world.ts:42-89`) follow the engine's documented subclass pattern (`world.md`, "Extending for a specific consumer"); keep them rather than switching to `getStore(def)`.
- Indexed `Position` writes: every caller uses `world.move` or `positions.set` (which re-indexes), apart from the dev teleport already in the backlog.
- Content registry (`src/content/registry.ts`): adequate for the systems-first phase. Its only coupling is the import order enforced by top-level await in `src/content/loader.ts:16-21`.

## Out of scope

- `README.md` lists vi keys and the numpad, which `src/ui/input.ts:3-12` does not map (review 1/4).
- Closed doors are generated (`src/content/themes/stone-dungeon.ts:36`) but no action opens them (review 3).
- Inspect panels show the stats captured at examine time and never refresh (`src/game/game.ts:356-360`) (review 4).
- `docs/agent/README.md` describes `src/ecs/*` files that no longer exist (review 1).
- Autosave runs on every kill and pickup (`src/game/game.ts:251`, `:261`); IndexedDB write frequency not checked (review 4).
- `Game.theme` is assigned in `loadFromState` (`src/game/game.ts:687`) but never read there.
