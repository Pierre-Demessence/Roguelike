---
title: Extract Generic World Into src/ecs/
created: 2026-04-17
status: backlog
priority: medium
tags: [ecs, architecture, refactor, engine-purity]
---

# Extract Generic World Into `src/ecs/`

## Problem

[src/game/world.ts](../../src/game/world.ts) is the project's ECS orchestrator, but it
violates the engine-purity boundary declared in
[docs/technical/ecs/README.md](../technical/ecs/README.md)
("Project-agnostic ECS primitives in `src/ecs/`… zero imports from game-specific code").

The current `World` class:

- Imports every game-specific component def (`AIDef`, `FighterDef`, `EquippableDef`, …)
  and every game-specific tag (`PlayerTag`, `BlockerTag`, `DeadTag`, …).
- Exposes typed getters per component (`fighters`, `ais`, `goldDrops`, …).
- Embeds game semantics in `getBlockingAt` / `getItemsAt` / `getGoldAt` / `isOccupied`
  (hardcodes "item = has `itemInfos`", "blocker = `BlockerTag` + not `DeadTag`").
- Owns `transferPlayer` / `transferItem` that hardcode every component to copy;
  adding a new player-carried component requires editing the method.

But the **bulk** of what `World` does is project-agnostic: id allocation, component/tag
registration, `spawn()` from templates, `query()`, destroy, serialization loop, dev-mode
`requires` validation, spatial hook wiring. All of that belongs in `src/ecs/`.

## Goal

Split `World` into two layers:

1. **`src/ecs/world.ts`** — a generic `World` (aka `Registry`) class with **zero** imports
   from `src/components/`, `src/game/`, or `src/content/`. Only depends on other `src/ecs/`
   primitives (`ComponentStore`, `TagStore`, `QueryBuilder`, `SpatialIndex`, `EventBus`,
   `EntityTemplate`).
2. **`src/game/world.ts`** — a thin subclass (or composition) that registers the game's
   component/tag defs and adds game-specific helpers (`getBlockingAt`, `getItemsAt`,
   `transferPlayer`, typed getters if kept).

## Non-goals

- Not renaming the exported symbol at call sites — consumers keep importing `World` from
  `@/game/world`. The game subclass stays the public face.
- Not changing save format. `toJSON` / `fromJSON` still produce the same shape;
  the generic version just iterates the registry.
- Not tackling the other engine-purity items identified in the investigation
  (tick runner, event bus ownership, lifecycle hooks, deferred destroy). Those are
  separate plans that build on this one.

## Proposed API

### `src/ecs/world.ts` (new)

```ts
export class World {
  readonly spatial: SpatialIndex;

  // Entity lifecycle
  createEntity(): EntityId;
  destroyEntity(id: EntityId): void;

  // Registration (must be called before set/spawn)
  registerComponent<T>(def: ComponentDef<T>): ComponentStore<T>;
  registerTag(def: TagDef): TagStore;

  // Lookups
  getStore<T>(def: ComponentDef<T>): ComponentStore<T>;
  getTag(def: TagDef): TagStore;
  // Or by name (for serialization & template spawn):
  getStoreByName(name: string): ComponentStore<unknown> | undefined;
  getTagByName(name: string): TagStore | undefined;

  // Spatial opt-in — caller designates which component carries {x,y}
  enableSpatial<T extends { x: number; y: number }>(def: ComponentDef<T>): void;

  // Movement helper — only usable if enableSpatial was called
  move(id: EntityId, x: number, y: number): void;

  // Queries
  query<A>(d1: ComponentDef<A>): QueryBuilder<[A]>;
  query<A, B>(d1: ComponentDef<A>, d2: ComponentDef<B>): QueryBuilder<[A, B]>;
  // … up to arity 4 (match current signature)

  // Spawn
  spawn(template: EntityTemplate, overrides?: Record<string, unknown>): EntityId;

  // Bookkeeping
  clearAllDirty(): void;

  // Serialization (generic — iterates registry)
  toJSON(): Record<string, unknown>;
  loadJSON(data: Record<string, unknown>): void;  // in-place load on existing registry
  static fromJSON(data: unknown, registerFn: (w: World) => void): World;
}
```

### `src/game/world.ts` (shrunk)

```ts
export class World extends EcsWorld {
  constructor() {
    super();

    // Register all game components and tags
    this.positions = this.registerComponent(PositionDef);
    this.renderables = this.registerComponent(RenderableDef);
    // … rest of the current registrations

    this.players = this.registerTag(PlayerTag);
    // … rest of the current tag registrations

    this.enableSpatial(PositionDef);
  }

  // Typed convenience getters (unchanged public API)
  readonly positions: ComponentStore<Position>;
  readonly fighters: ComponentStore<Fighter>;
  // …

  // Game-specific helpers (stay here)
  getBlockingAt(x: number, y: number): EntityId | undefined { /* … */ }
  getItemsAt(x: number, y: number): EntityId[] { /* … */ }
  getGoldAt(x: number, y: number): EntityId | undefined { /* … */ }
  isOccupied(x: number, y: number): boolean { /* … */ }
  transferPlayer(playerId: EntityId, from: World): void { /* … */ }
}
```

### EventBus placement

Keep `events` on the game subclass for now (not on the generic `EcsWorld`).
Rationale: event type is `GameEvent`, which is game-specific. Moving event-bus
ownership out of `World` entirely is tracked as a **separate** plan (see
*Related work* below).

## Subtasks

### Phase 1 — Create the generic engine class

- [ ] Create `src/ecs/world.ts` exporting a generic `World` (consider renaming to
  `Registry` internally to avoid shadowing — export as `World` for the subclass to extend,
  or export under `EcsWorld`).
- [ ] Port: `createEntity`, `destroyEntity`, `registerComponent`, `registerTag`,
  `getStoreByName`, `getTagByName`, `query(...)`, `spawn(...)`, `clearAllDirty`,
  `toJSON`, `loadJSON` (new in-place variant for use by subclass `fromJSON`).
- [ ] Port the dev-mode `requires` validation wiring into `registerComponent`.
- [ ] Add `enableSpatial(def)` that installs `onSet` / `onDelete` hooks on the given
  store and exposes `world.spatial` / `world.move(id, x, y)`.
- [ ] Write `src/ecs/world.test.ts` covering: id allocation, component/tag registration,
  destroy cleans all stores, `enableSpatial` + `move` updates the index, generic
  `spawn` with overrides, generic `toJSON`/`loadJSON` round-trip, query DSL.
- [ ] Confirm tests pass with `npm test src/ecs/world.test.ts`.
- [ ] Verify: `grep_search` in `src/ecs/world.ts` returns **zero** matches for
  `from '@/components'`, `from '@/game'`, `from '@/content'`.

### Phase 2 — Refactor the game subclass

- [ ] Change `src/game/world.ts` to `extends` the new engine `World` (or compose it).
- [ ] Remove the registry / store-name / next-id / spawn / query / spatial wiring code
  that duplicates the engine class.
- [ ] Keep the typed component/tag getters (`positions`, `fighters`, `players`, …).
  Preferred implementation: store them as `readonly` fields assigned in the constructor
  from `registerComponent` return values (no getter functions).
- [ ] Keep `getBlockingAt` / `getItemsAt` / `getGoldAt` / `isOccupied` in the game
  subclass (they embed game semantics).
- [ ] Keep `transferPlayer` / `transferItem` in the game subclass for now
  (generalizing them is a separate concern — see *Follow-ups*).
- [ ] Adjust `fromJSON` to use the subclass constructor + inherited `loadJSON`.

### Phase 3 — Validate compatibility

- [ ] Run full test suite: `npm test`. All existing tests must pass without source
  changes in files that `import { World } from '@/game/world'` (21 importers listed
  in the investigation — see *Appendix*).
- [ ] Run `npm run build` (tsc + vite) and confirm no type errors.
- [ ] Manual smoke test: start a new game, save, load, descend a level, transfer works.

### Phase 4 — Documentation

- [ ] Add `docs/technical/ecs/world.md` documenting the engine `World` API
  (following the pattern of existing ECS docs — API table, algorithm notes, examples
  that use **generic** component defs only, no game components).
- [ ] Update `docs/technical/ecs/README.md` to list `world.md`.
- [ ] Update `docs/technical/world.md` to clarify it documents the **game subclass**;
  point to `docs/technical/ecs/world.md` for the engine base.
- [ ] Update `docs/architecture.md` if it references the old `World` shape.
- [ ] Update `docs/agent/README.md` if it references `src/ecs/` invariants.
- [ ] Update `docs/roadmap/architecture-roadmap.md`: add a new Tier 1 item
  "Generic World extraction" marked ✅ DONE (or similar) with a link to this plan.

### Phase 5 — Peer review & handoff

- [ ] Run the mandatory peer-review loop (`runSubagent` review helper) with an
  explicit instruction: "You are a subAgent. Do not edit code. Do not use
  `askQuestions`. Review the ECS generic World extraction for correctness, ECS
  purity (zero game imports in `src/ecs/`), API compatibility with existing 21
  call sites, test coverage, and documentation completeness. Return `LGTM` or a
  structured list of actionable issues."
- [ ] Fix all reported issues; re-run until `LGTM`.
- [ ] Before the final commit, tick every `- [x]` box above.
- [ ] Move this file from `docs/plans/ecs-generic-world.md` to
  `docs/plans/done/ecs-generic-world.md` **in the same commit** as the
  implementation.

## Follow-ups (out of scope for this plan)

These items were identified alongside this extraction but are deliberately deferred to
keep this plan focused:

- **A1** — Multi-observer `onSet` / `onDelete` hooks on `ComponentStore`
  (blocks A3 / plugins).
- **A2** — Deferred destroy queue (`world.queueDestroy` + flush).
- **A3** — Entity-lifecycle events (`EntityCreated`, `EntityDestroyed`).
- **B3** — Move `EventBus` ownership from `World` up to `Game`, pass via context.
- **B4** — Extract `TickRunner` from `Game.runSystems`.
- **B2** — Generic `world.transferEntity(id, fromWorld)` that iterates the registry.
- **B6** — Generalize `getBlockingAt` / `getItemsAt` into a predicate-based
  `spatial.findAt(x, y, predicate)` primitive.

Each deserves its own `docs/plans/<name>.md` when picked up.

## Risk Analysis

| Risk | Likelihood | Mitigation |
|---|---|---|
| Breaking one of the 21 `@/game/world` importers | Medium | Keep the public API of the game subclass **identical** (same getters, same method signatures). Run full test suite after each subtask. |
| Subtle change in store-registration order affecting save format | Low | Preserve original registration order in the game subclass constructor; serialization iterates the registry, so order matters for reproducibility. Add a round-trip test. |
| Spatial index double-wire (engine + game both register hooks) | Low | Only the engine class does the wiring, invoked once via `enableSpatial(PositionDef)` from the subclass constructor. Assert in `enableSpatial` that it hasn't been called before. |
| Dev-mode `requires` validation reacting differently when `spawning` flag is suppressed | Low | Move the `spawning` flag into the engine class; preserve existing behavior (suppressed during `spawn`, re-run after all components attached). Covered by `validation.test.ts`. |
| Type-inference regressions on `query(...)` tuple generics | Medium | Copy the four overloads verbatim; keep them on the engine class so game subclass inherits them. Add a type-level test with `expectTypeOf`. |

## Appendix — Known `@/game/world` importers (21)

Run-time importers that must keep working unchanged:

- Tests: `src/systems/regen.test.ts`, `src/mechanics/combat.test.ts`,
  `src/systems/ai.test.ts`, `src/systems/action-executor.test.ts`,
  `src/ui/ui-sync-listener.test.ts`, `src/mechanics/weight.test.ts`,
  `src/game/world.test.ts`, `src/game/tile-tooltip.test.ts`,
  `src/game/entity.test.ts`, `src/rendering/minimap-renderer.test.ts`.
- Type imports: `src/mechanics/combat.ts`, `src/systems/ai.ts`,
  `src/ui/ui-sync-listener.ts`, `src/mechanics/weight.ts`,
  `src/systems/action-executor.ts`, `src/rendering/tile-renderer.ts`,
  `src/rendering/minimap-renderer.ts`, `src/rendering/base-renderer.ts`,
  `src/rendering/ascii-renderer.ts`, `src/types/system.ts`.
- Test helper: `src/test/helpers.ts`.

## Related Documents

- [docs/plans/ecs-purity-audit.md](ecs-purity-audit.md) — earlier purity audit
  (focused on singleton `playerId` and UI sync, already implemented).
- [docs/roadmap/architecture-roadmap.md](../roadmap/architecture-roadmap.md) —
  overall ECS roadmap.
- [docs/technical/ecs/README.md](../technical/ecs/README.md) — engine primitives index.
- [docs/technical/world.md](../technical/world.md) — current (pre-split) World doc.
