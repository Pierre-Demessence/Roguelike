---
title: ECS Engine Audit — Improvements & Engine/Game Separation
created: 2026-04-17
status: backlog
priority: medium
tags: [ecs, architecture, audit, engine-purity, technical-debt]
---

# ECS Engine Audit

A catalog of improvements identified while auditing [src/ecs/](../../src/ecs),
[src/game/world.ts](../../src/game/world.ts), [src/game/game.ts](../../src/game/game.ts),
the systems layer, and [packages/ecs/docs/](../../packages/ecs/docs).

This complements:

- [docs/roadmap/architecture-roadmap.md](../roadmap/architecture-roadmap.md) —
  the original Tier 1-4 roadmap (most items complete).
- [docs/plans/ecs-purity-audit.md](ecs-purity-audit.md) — earlier purity audit
  focused on singleton `playerId` and UI sync (implemented).

The items below are **additional** to both of those documents. None are bugs;
all are leverage opportunities for future work.

---

## Section A — New Engine Improvements

Enhancements to `src/ecs/` primitives that aren't yet on the roadmap.

### A1. Multi-observer store hooks ✅ DONE

*Implemented in commit following this section — see `ComponentStore.subscribe`.*

| | |
|---|---|
| **Problem** | `ComponentStore.onSet` / `onDelete` / `onValidate` are single-slot mutable fields. Only one observer can wire in (today: `SpatialIndex`). Adding dirty-listeners, a debug inspector, or plugins would clobber the existing hook. |
| **Solution** | Converted each hook to a subscribe/unsubscribe list (like `EventBus`): `store.subscribe(event, fn)` returns an unsubscribe function. Events: `'set'`, `'delete'`, `'validate'`. Emission order within `set()` unchanged: `validate` → `delete` (if replacing) → `set`. `store.validate(id)` triggers validate handlers explicitly (used by `EcsWorld.spawn`). |
| **Effort** | Short — ~40 lines in `ComponentStore`. |
| **Unlocks** | A3 lifecycle events, plugin architecture (roadmap 4.4), dev inspector (roadmap 4.2). |
| **Dependencies** | None. |

### A2. Deferred destroy queue ✅ DONE

*Implemented in commit following this section — see `EcsWorld.queueDestroy` / `flushDestroys`.*

| | |
|---|---|
| **Problem** | `destroyEntity()` during iteration mutates the very store a system is iterating — unsafe. Systems currently work around this by collecting IDs then destroying after the loop. |
| **Solution** | `world.queueDestroy(id)` enqueues (dedupes via `Set`); `world.flushDestroys()` drains the queue at end of tick (sibling to `events.flush()` + `clearAllDirty()`). Call sites opt in — existing `destroyEntity` still available for cases where immediate removal is required. |
| **Effort** | Short — ~30 lines. |
| **Unlocks** | Safer system code; batch destruction events (A3). |
| **Dependencies** | None, but pairs naturally with B4 (TickRunner). |

### A3. Entity-lifecycle events ✅ DONE

| | |
|---|---|
| **Problem** | No first-class events for `EntityCreated`, `EntityDestroyed`, `ComponentAdded`, `ComponentRemoved`. Plugins, network sync, and the dev inspector need these. |
| **Solution** | Emit lifecycle events on a dedicated internal bus (separate from the game's `GameEvent` bus to avoid polluting `GameEvent` union typing). Handlers register via `world.lifecycle.on(...)`. |
| **Effort** | Mid — ~80 lines (after A1). |
| **Unlocks** | Entity inspector (roadmap 4.2), plugin architecture (roadmap 4.4), future multiplayer sync. |
| **Dependencies** | A1 (multi-observer hooks). |

**Implementation notes (done):**

- Added `packages/ecs/src/lifecycle.ts` with `LifecycleEvent` type union.
- `EcsWorld` gained `readonly lifecycle = new EventBus<LifecycleEvent>()`.
- `createEntity()` / `destroyEntity(id)` emit `EntityCreated` / `EntityDestroyed`.
- `registerComponent(def)` now subscribes `set` → `ComponentAdded`, `delete` → `ComponentRemoved`. A `set()` over an existing id naturally fires `ComponentRemoved` then `ComponentAdded` (since `ComponentStore.set` already invokes delete handlers when replacing), giving consumers free update semantics.
- Queue-based: call `world.lifecycle.flush()` to dispatch. Subscribers are engine-internal and do **not** survive world swaps.
- `package.json` exports `@pierre/ecs/lifecycle`; barrel re-exports `LifecycleEvent`.
- Added 4 tests under `describe('lifecycle events', ...)` in `world.test.ts`.

### A4. Scheduler phases ✅ DONE

| | |
|---|---|
| **Problem** | All system ordering is per-pair via `runAfter` / `runBefore`. With 10+ systems, phase groups are clearer than dependency chains. |
| **Solution** | Add optional `phase?: string` on `SchedulableSystem`; scheduler enforces phase order first, then DAG-sorts within each phase. **Phase names are user-declared when the scheduler is constructed — the core ships no defaults.** Each game/app picks the phase vocabulary that suits it (a turn-based game might use `['input', 'logic', 'fov', 'render']`; a real-time platformer might use `['input', 'physics', 'post-physics', 'render']`; Snake just `['tick', 'render']`). |
| **Effort** | Mid — ~100 lines in `Scheduler`. |
| **Unlocks** | Simpler system declarations, easier mental model for contributors. |
| **Dependencies** | None. |
| **GP alignment** | Pattern-matches Bevy `Schedule`/`SystemSet`. Core stays domain-neutral because phase names are an app-layer concern. |

**Implementation notes (done):**

- `new Scheduler({ phases: [...] })` opts into phase mode; the no-args constructor preserves legacy DAG-only behaviour 1-for-1.
- `add()` validates that every system's `phase` matches the declared list (or is absent in legacy mode); throws otherwise.
- `build()` groups systems by phase, validates no cross-phase `runAfter`/`runBefore` edges, then DAG-sorts each phase independently — cross-phase ordering is expressed through the phase list only.
- Duplicate phase names in the constructor throw immediately.
- 10 new tests under `describe('phases', ...)` cover phase ordering, within-phase DAG, missing/extra/unknown phases, cross-phase edges (both directions), duplicate-phase-name, cycle detection within a phase, and the `order` property.
- Roguelike callers unchanged — they still use the zero-args constructor. Phase adoption is opt-in.

### A5. Declared component reads/writes ✅ DONE

| | |
|---|---|
| **Problem** | Systems can't declare data access. Blocks future parallel scheduling and makes it impossible to statically detect "system X forgot to declare dep on Y". |
| **Solution** | Add optional `reads?: ComponentDef[]`, `writes?: ComponentDef[]` to `SchedulableSystem`. Dev-mode: warn if a system reads a component whose last writer isn't in its `runAfter` chain. |
| **Effort** | Mid — ~120 lines. |
| **Unlocks** | Foundation for parallel system execution (Web Workers), stricter dependency checking. |
| **Dependencies** | Scheduler (done), archetype cache (roadmap 3.1) is synergistic. |

**Implementation notes (done):**

- Added optional `reads?: readonly ComponentRef[]` and `writes?: readonly ComponentRef[]` to `SchedulableSystem`. `ComponentRef` is a minimal `{ readonly name: string }` shape — `ComponentDef<T>` satisfies it, so systems usually just pass the same definitions they register.
- Metadata only — zero runtime cost in production. In DEV mode (`import.meta.env.DEV`), `build()` walks the sorted order and emits a single `console.warn` per implicit read→write edge.
- The check does a transitive-closure pass over `runAfter`/`runBefore` edges and then walks the sorted order tracking the most recent writer per component. A reader that sees a prior writer not in its predecessor set triggers the warning.
- Self-writes are skipped (a read+write on the same system doesn't warn about itself), and unrelated components never warn.
- 6 new tests cover: clean runAfter chain, missing dependency warns, transitive chain, runBefore from the writer side, unrelated components ignored, self read+write skipped.

### A6. System lifecycle hooks ✅ DONE

| | |
|---|---|
| **Problem** | Systems only have `run`. Systems needing setup (subscriptions, caches) do it lazily on first `run` or via module-level side effects. No symmetric teardown. |
| **Solution** | Extend `SchedulableSystem` with optional `init?(ctx)` / `dispose?(ctx)`. Scheduler calls on `add` / `remove`. |
| **Effort** | Short — ~30 lines. |
| **Unlocks** | Hot-swappable systems, cleaner tests, plugin architecture (roadmap 4.4). |
| **Dependencies** | None. |

**Implementation notes (done):**

- Added optional `init?(ctx)` and `dispose?(ctx)` hooks to `SchedulableSystem<TCtx>`.
- `Scheduler.run(ctx)` lazy-inits any uninitialized systems before their first run, and drains any deferred disposes first.
- `Scheduler.remove(name)` defers `dispose(ctx)` until the next `run(ctx)` — that way dispose receives a live tick context instead of `undefined`.
- Added `Scheduler.disposeAll(ctx)` for explicit shutdown.
- 5 new tests cover lazy init, init-before-run ordering, deferred dispose with new-tick ctx, skipped dispose when removed before init, and `disposeAll` followed by fresh init.
- No existing callers changed — hooks are purely additive.

### A7. Generalized spatial wiring ✅ DONE

| | |
|---|---|
| **Problem** | `SpatialIndex` wiring is hardcoded in `World` constructor to the `positions` store. Other positional components (future: multi-tile entities, anchor points) can't reuse it. |
| **Solution** | `world.enableSpatial(def)` for any `ComponentDef` whose value has `{x, y}` shape. Defer to B1 where this naturally lives on the engine `World`. |
| **Effort** | Short — ~20 lines. |
| **Unlocks** | Reusable for any positional component type. |
| **Dependencies** | **B1** (generic World). |

### A8. Composable templates ✅ DONE

| | |
|---|---|
| **Problem** | `EntityTemplate` is flat. [src/content/builders.ts](../../src/content/builders.ts) manually merges race + class + base stats into creature templates — no prefab inheritance or mixin in the engine. |
| **Solution** | `composeTemplates(...templates): EntityTemplate` in `src/ecs/template.ts` — shallow-merge component data by name (later wins), union tags, take name from the last template. |
| **Effort** | Short — ~40 lines + tests. |
| **Unlocks** | Cleaner content builders, mod-friendly template overrides. |
| **Dependencies** | None. |

**Implementation notes (done):**

- Exported `composeTemplates(...templates)` from `@pierre/ecs`.
- Shallow-merges `components` by key (later wins, no deep merge of values).
- Unions `tags` with de-duplication, preserving first-seen order.
- `name` comes from the last template.
- Throws on zero inputs; does not mutate inputs; omits empty `components`/`tags` from the result.
- 7 new tests in `packages/ecs/src/template.test.ts`. Call-site refactor of `src/content/builders.ts` intentionally deferred — the engine primitive ships unblocked.

### A9. Batch spawn ✅ DONE

| | |
|---|---|
| **Problem** | Room population calls `world.spawn()` in a loop; each call re-enters the validation-suppression dance (`this.spawning = true` / `false` / re-validate). |
| **Solution** | `world.spawnBatch(templates): EntityId[]` suppresses validation once for the whole batch, re-validates all at the end. |
| **Effort** | Short — ~30 lines. |
| **Unlocks** | Minor perf win for large spawns; cleaner call sites. |
| **Dependencies** | **B1** (generic World is where this lands). |

**Implementation notes (done):**

- `EcsWorld.spawnBatch(entries)` where `entries: { template, overrides? }[]`.
- Extracted internal `_spawnCore` (no validation) and `_validateEntity`; `spawn()` now composes them, preserving the one-entity path unchanged.
- DEV `requires` validation is suppressed across the entire batch, then runs once per entity at the end.
- 4 new tests in `packages/ecs/src/world.test.ts`. Call-site adoption (e.g. room population) intentionally deferred.

### A10. Per-component migrations ✅ DONE

| | |
|---|---|
| **Problem** | [src/persistence/migrations.ts](../../src/persistence/migrations.ts) registers world-wide migrations keyed by `SAVE_VERSION`. Renaming one field in `FighterDef` forces writing a full-world migration that touches the entire save blob. |
| **Solution** | Let `ComponentDef<T>` declare its own `version: number` and `migrations: Record<fromVersion, (raw) => raw>`. `ComponentStore.fromSerialized` applies them transparently before `def.deserialize`. |
| **Effort** | Mid — ~120 lines + `component-store.test.ts` migration coverage. |
| **Unlocks** | Localized schema evolution; removes the "migrations are all-or-nothing" friction before real saves ship. |
| **Dependencies** | Roadmap 2.3 (migration registry) — done. |

**Implementation notes (done):**

- Added optional `version?: number` (default `0`) and `migrations?: Record<number, ComponentMigration>` to `ComponentDef<T>`. `ComponentMigration = (raw, label) => unknown`.
- `ComponentStore.toSerialized(def)` emits the legacy `[[id, value], ...]` array for unversioned defs (backward-compatible) and a `{ version, entries }` wrapper once `version > 0`.
- `ComponentStore.fromSerialized` auto-detects both shapes. For the wrapper, it reads `version`, then applies `migrations[saved]`, `migrations[saved+1]`, ..., `migrations[version-1]` to each entry before `def.deserialize`. Legacy arrays are treated as `version === 0`, so bumping a def from unversioned to `version: 1` + supplying `migrations[0]` is enough to migrate old saves.
- Clear errors for a missing migration step and for saves newer than `def.version` (no downgrades).
- World-level migrations in `src/persistence/migrations.ts` remain available for cross-component structural changes; per-component migrations handle the common localized case.
- 8 new tests cover: shape switch, legacy-array migration chain, single-step migration, pass-through when versions match, missing-step error, future-version error, round-trip.

### A11. Entity-ID remapping on import — **not pursued**

| | |
|---|---|
| **Problem** | Serialization writes `[id, value]` tuples per store. Loading a save into a different world or merging two saves (rare, but real for "templates as saves" workflows) needs ID remapping. |
| **Solution** | Optional `loadJSON(data, { remap: Map<oldId, newId> })` path. |
| **Effort** | Mid — ~100 lines. |
| **Status** | **Skipped until a concrete driver appears.** Neither the current roguelike nor any prototype on the [prototype-games-roadmap ladder](../roadmap/prototype-games-roadmap.md) (Snake, Asteroids, platformer, 3D, networked pong) needs to merge or import entity graphs — each spawns its own fresh world. Revisit if mod-import, save-slot merging, or multiplayer world-join becomes a real feature. Also listed in the "Items NOT Pursued" section below. |
| **Dependencies** | **B1** (generic World). |

### A12. Already on the roadmap

These are identified but unchecked in
[docs/roadmap/architecture-roadmap.md](../roadmap/architecture-roadmap.md):

- **3.1** Archetype cache
- **3.2** Entity pooling + generation counter
- **3.4** Render layers & culling
- **4.2** Entity inspector (dev overlay)
- **4.4** Plugin / hook architecture
- **4.5** Centralized keybinding registry (plan exists: [docs/plans/keybinding-system.md](keybinding-system.md))

No new plan needed — tracked elsewhere.

---

## Section B — Engine/Game Separation (ECS purity)

[packages/ecs/docs/README.md](../../packages/ecs/docs/README.md) states
`src/ecs/` primitives have **zero imports from game-specific code**, but the
current `World` in `src/game/world.ts` imports every game component and tag.
Most of what it does **is** project-agnostic and should live in `src/ecs/`.

### B1. Extract generic `World` into `src/ecs/` ✅ DONE

| | |
|---|---|
| **Problem** | `src/game/world.ts` owns id allocation, component/tag registration, `spawn`, `query`, `destroyEntity`, serialization, dev-mode `requires` validation, and spatial wiring — all project-agnostic. No generic `World` exists in `src/ecs/`. |
| **Solution** | Split into `src/ecs/world.ts` (generic, zero game imports) + thin subclass in `src/game/world.ts` (registers game components, keeps game-specific helpers). |
| **Effort** | Mid — ~300 lines, mostly code motion. |
| **Unlocks** | A7, A9, A11, B2, B3, B4, B6, B8. Foundational. |
| **Dependencies** | None. |
| **Plan** | [docs/plans/done/ecs-generic-world.md](done/ecs-generic-world.md) — detailed subtask checklist, API proposal, risk table, 21-importer appendix. |

### B2. Generic entity transfer ✅ DONE

| | |
|---|---|
| **Problem** | `World.transferPlayer` / `World.transferItem` hardcode every component to copy. Adding a new player-carried component (e.g. a `Buffs` component) requires editing `transferPlayer`. |
| **Solution** | Generic `world.transferEntity(id, fromWorld, componentNames?)` that iterates the component registry. Component names default to "all registered". Game layer only needs to call it + manage tags. |
| **Effort** | Short — ~40 lines. |
| **Unlocks** | Friction-free addition of new components; testable level-transition logic. |
| **Dependencies** | **B1**. |

**Implementation notes (done):**

- `EcsWorld.transferEntity(id, from, componentNames?)` copies all registered components by default (or a filtered subset), deep-cloning each value via `structuredClone` so the two worlds never share references.
- Preserves the entity id and bumps `nextId` to avoid collisions with later `createEntity()` calls.
- Tags are explicitly NOT transferred — the audit called that out as application-semantic, so the game layer owns tag handling.
- `World.transferPlayer` / `transferItem` are now one-line wrappers around `transferEntity`; adding a new player-carried component no longer requires editing those methods.
- 5 new tests in `packages/ecs/src/world.test.ts` cover default-all transfer, tag-omission, filter-subset, unknown-component-in-filter, and `nextId` bump.

### B3. Move EventBus ownership out of World ✅ DONE

| | |
|---|---|
| **Problem** | `EventBus` lives on `World` but must survive world swaps during level transitions — [src/game/game.ts](../../src/game/game.ts) does `this.world.events = oldWorld.events;` (a leaky hack). |
| **Solution** | Move the session-level `EventBus` up to `Game`; pass it via `TurnContext`. Each `World` may still have a short-lived lifecycle bus if A3 is adopted (for engine-internal events). |
| **Effort** | Short — ~60 lines, mostly call-site changes. |
| **Unlocks** | Clean world lifecycle, no leaky `events =` reassignment. |
| **Dependencies** | **B1** (cleaner after the split). |

**Implementation notes (done):**

- `TurnContext` now carries `events: EventBus<GameEvent>`; `ActionContext` (used by `action-executor` + `ai`) grew the same field.
- `Game` owns `private readonly events = new EventBus<GameEvent>()`; `World` no longer has an `events` field.
- Removed the `this.world.events = oldWorld.events;` reassignment in `generateLevel()`.
- `meleeAttack` / `performSingleAttack` / `kill` in `src/mechanics/combat.ts` take an `events` param (2nd position).
- `processAI` gained an `events` param to thread through to `ActionContext`.
- Test helper `createTestContext` defaults `events: new EventBus()`; test fixtures that inspected events switched from `world.events.on(...)` / `world.events.flush()` to `ctx.events.*`.

### B4. Extract `TickRunner` from `Game.runSystems` ✅ DONE

| | |
|---|---|
| **Problem** | `Game.runSystems()` hand-orchestrates: `turnNumber++`, `events.flush()`, `clearAllDirty()`, context rebuild on world swap, `TurnCompleted` emission. This is engine-level bookkeeping, not game logic. |
| **Solution** | Shipped as two-layer split. Core owns `TickSource` interface + `TickRunner` ceremony (`packages/ecs/src/tick-source.ts`, `packages/ecs/src/tick-runner.ts`). Concrete `TickSource` impls live in `packages/ecs/src/modules/tick/` (today: `ManualTickSource`). `Game` now drives `tickSource.tick()`; per-tick mutations moved into `contextFactory`; post-tick logic into `onTickComplete`. Mid-tick world-swap replaced by a queued `pendingTransition` applied between ticks — the tick is atomic. `TurnCompleted` emission lives in a tail system (`turn-complete-emitter`) ordered after render, so it drains on the runner's flush. |
| **Effort** | Mid — shipped in two commits (engine split + game migration). |
| **Unlocks** | Real-time/fixed-step/hybrid prototypes (just swap `TickSource`). Clean atomic tick semantics. |
| **Dependencies** | **B1**, B3 — both done. |
| **Plan** | See [docs/plans/done/tick-runner-and-source.md](done/tick-runner-and-source.md). |
| **GP alignment** | Step 4 of the general-purpose roadmap (M2) — done in the same cut. |

### B5. Turn-cycler utility ✅ DONE

| | |
|---|---|
| **Problem** | `Game.advanceTurn` / `allControlledEntitiesActed` / `getActiveEntityId` operate purely on tag stores (`ActiveTurnTag`, `PlayerControlledTag`, `CameraTargetTag`) — reusable logic, but currently tangled into `Game`. |
| **Solution** | Extract to a turn-cycling utility parameterized by the three tag defs. **Location is NOT `packages/ecs/src/`** — turn cycling is a turn-based-genre concern, not a core ECS primitive. Land it either in the game layer (`src/game/turn-cycler.ts`) or in a dedicated opt-in turn-based module (`packages/ecs/src/turn-based/` or a sibling `packages/ecs-turn-based` package). |
| **Effort** | Short — ~60 lines. |
| **Unlocks** | Reusable turn-cycling for any tag-driven turn model; testable in isolation. |
| **Dependencies** | **B1**. Independent of B4 / M2. |
| **Plan** | See [docs/plans/done/turn-cycler.md](done/turn-cycler.md). |
| **GP alignment** | A real-time prototype (Snake, Asteroids) uses none of this. Keeping it out of `packages/ecs/src/` root preserves the layer contract: core = domain-neutral, modules = opt-in. |

**Implementation notes (done):**

- Added `packages/ecs/src/modules/turn-based/turn-cycler.ts` exporting `TurnCycler` and `TurnCyclerTags`. Parameterized by three tag defs (`controlled`, `activeTurn`, optional `cameraTarget`). Exposes `activeEntityId`, `allControlledEntitiesActed`, and `advance(): boolean` with the same semantics as the inlined `Game` methods it replaces.
- Landed as a **first-class opt-in module** under `packages/ecs/src/modules/turn-based/`, exported via the `@pierre/ecs/modules/turn-based` subpath (plan's Option B). The package uses a wildcard subpath (`@pierre/ecs/modules/*`) so additional modules (spatial, time, input, render, …) drop in with zero config churn. This aligns with the [general-purpose-ecs-roadmap.md](../roadmap/general-purpose-ecs-roadmap.md) Module Catalog shape (core stays domain-neutral; genre-specific helpers ship as opt-in modules under `src/modules/`). Consumers pay for it only when they import it.
- Refactored `Game.advanceTurn` / `allControlledEntitiesActed` / `getActiveEntityId` to one-line delegations via a private `makeTurnCycler()` helper that rebuilds the cycler per call — captures 3 tag-store refs; no invalidation logic needed on world swaps.
- Added `./turn-based` to the `@pierre/ecs` package exports and to the TS/vite/vitest path aliases.
- 7 new tests in `packages/ecs/src/modules/turn-based/turn-cycler.test.ts` cover: empty controlled set, single entity no-op, multi-entity round-robin, camera-target lockstep, camera-target absent, ghost active entity, mid-round entity addition. Tests use `@pierre/ecs/test-utils` for engine-local setup (zero game-layer imports).

### B6. Predicate-based spatial lookups ✅ DONE

| | |
|---|---|
| **Problem** | `World.getBlockingAt` / `getItemsAt` / `getGoldAt` / `isOccupied` embed game semantics (what tag = blocker, what component = item, what = gold) inside the engine-ish `World`. |
| **Solution** | Generic `world.spatial.findAt(x, y, predicate: (id) => boolean): EntityId[]` in the engine. Game-specific wrappers (`getBlockingAt`, etc.) move to the game subclass (or to systems that need them). |
| **Effort** | Short — ~40 lines. |
| **Unlocks** | Reusable positional queries for any predicate; decouples engine from game tag semantics. |
| **Dependencies** | **B1**. |

**Implementation notes (done):**

- Added `SpatialIndex.findAt(x, y, predicate): EntityId[]` and `findFirstAt(x, y, predicate): EntityId | undefined`. Both accept any `(id: EntityId) => boolean` predicate — the spatial index itself stays ignorant of what a "blocker" or "item" is.
- Refactored the 4 game wrappers in `src/game/world.ts` (`getBlockingAt`, `getGoldAt`, `getItemsAt`, `isOccupied`) to one-liners calling `findFirstAt` / `findAt` with their game-specific predicate. The game-semantic layer (blocker tag, item info component, dead-tag filter) stays in the game subclass, but the positional scan now lives in the engine.
- 6 new tests in `packages/ecs/src/spatial.test.ts` cover: multi-match, empty cell, no-match, first-only, no-first-match, and empty-cell-first.

### B7. Engine class agnostic of game tags ✅ DONE

| | |
|---|---|
| **Problem** | `World` constructor imports `PlayerTag`, `BlockerTag`, `DeadTag`, `PlayerControlledTag`, `ActiveTurnTag`, `CameraTargetTag` — all game-specific. |
| **Solution** | After B1, all tag registration moves to the game subclass constructor. Engine `World` knows nothing about which tags exist. |
| **Effort** | Zero additional — subsumed by **B1**. |
| **Unlocks** | Engine reusable in any turn-based project. |
| **Dependencies** | **B1** (included in its scope). |

### B8. Generic ECS test helpers ✅ DONE

| | |
|---|---|
| **Problem** | [src/test/helpers.ts](../../src/test/helpers.ts) is game-specific (`EntityBuilder.fighter()`, `.renderable()`). Engine-level tests in `src/ecs/` can't reuse it without pulling in game components. |
| **Solution** | Add a generic `createTestWorld<Defs>()` + generic `EntityBuilder<Defs>` in `src/ecs/test-utils.ts` (or `src/ecs/__tests__/`). The game helper in `src/test/` builds on top. |
| **Effort** | Mid — ~120 lines. |
| **Unlocks** | Engine-only unit tests that don't require game setup. |
| **Dependencies** | **B1**. |

**Implementation notes (done):**

- Added `packages/ecs/src/test-utils.ts` exporting `createTestWorld()`, `TestWorld`, `GenericEntityBuilder<W>`, and a convenience `entity(world)`. Also exposed via the `@pierre/ecs/test-utils` subpath export.
- `GenericEntityBuilder.with(def, value)` sets any component; `.tag(def)` adds any tag. Completely domain-neutral — callers pass the defs they've registered. The builder chains and returns the `EntityId` via `.build()`.
- The game-layer helper in `src/test/helpers.ts` keeps its ergonomic sugar (`.fighter()`, `.renderable()`, `.tagged('player')`) — it just doesn't need to be reinvented for the next game using the engine; that game can either use `GenericEntityBuilder` directly or subclass it.
- 7 new tests in `packages/ecs/src/test-utils.test.ts` cover empty world, registration, `with` + `tag` chaining, id accessor, and pre-created ids.

### B9. Visibility as a component (design decision)

| | |
|---|---|
| **Problem** | FOV system writes to `map.tiles[y][x].visible` — tightly couples FOV to the map structure. Visibility is effectively a per-entity property hiding inside the map. |
| **Solution (proposed)** | Extract visibility into a `Vision` component on the perceiver (bitset of visible tiles). FOV becomes a real component-writing system; rendering reads the component. |
| **Effort** | Long — ~300 lines + rendering changes; affects save format. |
| **Unlocks** | Per-entity FOV (pets, allies, security cameras), saveable exploration state per character. |
| **Dependencies** | None, but controversial — currently a design decision, not a clear win. Listed for completeness. |
| **Status** | **Not scheduled** — revisit if multi-entity FOV is required. |

### B10. Documentation alignment ✅ DONE

| | |
|---|---|
| **Problem** | [docs/technical/ecs/README.md](../technical/ecs/README.md) claims "zero imports from game-specific code", but `World` (the orchestrator) lives in `src/game/` and violates the spirit because no generic `World` exists in the engine. |
| **Solution** | After B1 lands, add `docs/technical/ecs/world.md` documenting the generic `World` API. Update `docs/technical/world.md` to clarify it documents the game subclass. Update `docs/architecture.md` and `docs/agent/README.md` as needed. |
| **Effort** | Short — included in B1 Phase 4. |
| **Unlocks** | Docs match reality. |
| **Dependencies** | **B1**. |

---

## Suggested Priority

Status mirrors the item sections above — ticked here for quick scan.

1. - [x] **B1** ([ecs-generic-world.md](done/ecs-generic-world.md)) — foundational, unblocks B2 / B3 / B4 / B6 / B7 / B8 / B10 + A7 / A9 / A11. Mid effort, mostly code motion. *(done — commit c42c688)*
2. - [x] **A1** (multi-observer hooks) + **A2** (deferred destroy) — tiny, high leverage, unblock A3 and plugins.
3. - [x] **B3** (event-bus ownership) — cleaned up the world-swap hack.
4. - [x] **B4** + **M2** (TickRunner + TickSource) ([done/tick-runner-and-source.md](done/tick-runner-and-source.md)) — atomic tick ceremony in core, concrete sources in `modules/tick/`, game migrated to `ManualTickSource`.
5. - [x] **A3** (lifecycle events) — small after A1, enables dev inspector (roadmap 4.2) and plugins (roadmap 4.4).
6. - [x] **A10** (per-component migrations) — removes "migrations are all-or-nothing" friction before real saves ship.
7. - [x] **M1** ([done/ecs-spatial-abstraction.md](done/ecs-spatial-abstraction.md)) — `SpatialStructure<TPos>` interface in core; `HashGrid2D` moved to `modules/spatial/`; `enableSpatial(def, structure?)` accepts any backend.
8. - [ ] Remaining roadmap Tier 3 / Tier 4 items (see A12).

> Convention: when an item lands, tick its box here AND mark the item section above
> with a `✅ DONE` header note pointing at the commit. This is a deliberate two-source-of-truth
> for ergonomics — priority list is for quick-scan, item sections hold the real detail.

---

## Items NOT Pursued (reasoning recorded)

- **B9** (visibility as component) — design controversy, no current gameplay need.
- **A11** (entity-ID remapping on import) — no concrete use case yet. Validated against the [prototype-games-roadmap ladder](../roadmap/prototype-games-roadmap.md): none of the planned prototypes (Snake, Asteroids, platformer, 3D, networked pong) need cross-world entity merging — each spawns its own fresh world. Revisit only when mod-import, save-slot merging, or multiplayer world-join becomes a concrete feature.
- Moving `dungeonLevel` / `turnNumber` / `killCount` into ECS as resource
  singletons — already assessed as "reasonable as-is" in
  [ecs-purity-audit.md Category B](ecs-purity-audit.md).

---

## Related Documents

- [docs/plans/ecs-generic-world.md](ecs-generic-world.md) — implementation plan for **B1**.
- [docs/plans/ecs-purity-audit.md](ecs-purity-audit.md) — earlier audit (singleton `playerId`, UI sync) — implemented.
- [docs/roadmap/architecture-roadmap.md](../roadmap/architecture-roadmap.md) — original Tier 1-4 roadmap.
- [packages/ecs/docs/README.md](../../packages/ecs/docs/README.md) — engine primitives index.
- [docs/technical/world.md](../technical/world.md) — current (pre-split) World doc.
