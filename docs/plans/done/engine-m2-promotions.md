---
status: in-progress
created: 2026-07-18
owner: pierre
---

# Engine M2 promotions (post rung-3)

Promote the five engine gaps confirmed at 2+ or 3+ consumers across the
three example prototypes (Snake, Asteroids, Platformer). All additive — no
breaking changes to the existing public API. Guiding rule: the engine
should absorb boilerplate that *every* consumer has written, not invent
abstractions one consumer hypothetically needs.

## Context

The three postmortems flagged these gaps with the following promotion-bar
status at the end of rung 3:

| Gap | Consumers | Shape variance | Promote? |
|---|---|---|---|
| A. `FixedIntervalTickSource` | 3/3 | Identical | **Yes** |
| B. `world.clearAll()` / `reset()` | 3/3 | Identical | **Yes** |
| C. Spatial projection utilities | 2 (Asteroids + Platformer) | Point + AABB | **Yes** (separate sub-module, not an `enableSpatial` option) |
| D. `simpleComponent<T>` | 3/3 | Identical boilerplate | **Yes** |
| E. `world.endOfTick()` | 2 (prototypes bypass `TickRunner`) + roguelike already uses `TickRunner` | Identical | **Yes** |

## Scope

### In

- Five additive engine exports (listed as tasks below).
- Migration of all three example prototypes to use the new APIs.
- Unit tests for each new primitive.
- Postmortem gap-table updates (tick a promoted-in-M2 column).

### Out

- No changes to `TickRunner` shape (it already chains the flushes internally).
- No changes to `enableSpatial` signature (rung-3 walked back the `{project}` option proposal).
- No changes to the roguelike (it uses `TickRunner`; endOfTick path is already handled there).
- No new sub-modules beyond `modules/spatial/projections`.

## Subtasks

- [x] **A. `FixedIntervalTickSource`**
  - [x] Create `packages/ecs/src/modules/tick/fixed-interval-tick-source.ts`.
  - [x] Owns a `setInterval` in `start()`, clears in `stop()`, idempotent on both.
  - [x] Emits `TickInfo { kind: 'fixed', deltaMs: intervalMs, tickNumber }`.
  - [x] Export from `modules/tick/index.ts`.
  - [x] Unit tests: fires N times over M ms (fake timers), `stop()` cancels, re-`start()` resumes, multiple subscribers.
  - [x] Migrate Snake, Asteroids, Platformer `main.ts`: drop the `setInterval` + `ManualTickSource` + manual cleanup; use `new FixedIntervalTickSource(MS)` + `.start()` / `.stop()`.

- [x] **B. `EcsWorld.clearAll()`**
  - [x] Add `clearAll(): void` method on `EcsWorld`.
  - [x] Clears every component store, tag store, `destroyQueue`, spatial structure (if enabled), and resets `nextId = 0`.
  - [x] Silent (no `EntityDestroyed` lifecycle storm); documented in the JSDoc.
  - [x] Unit tests: populated world becomes empty; `nextId` resets; spatial index cleared; subsequent `createEntity()` returns 0.
  - [x] Migrate Snake `resetGame()` (the 6-line explicit-clear block), Asteroids, Platformer to use `world.clearAll()` instead of per-store clears.

- [x] **C. Spatial projection utilities**
  - [x] Create `packages/ecs/src/modules/spatial/projections.ts`.
  - [x] Export:
    - `cellOfPoint(x: number, y: number, cellSize: number): { x: number; y: number }`
    - `cellsForAabb(x: number, y: number, w: number, h: number, cellSize: number): Iterable<{x:number;y:number}>` (generator)
    - `cellsForCircle(cx: number, cy: number, r: number, cellSize: number): Iterable<{x:number;y:number}>` (generator, bounding-box of the circle)
  - [x] Re-export via `modules/spatial/index.ts`.
  - [x] Unit tests for each function: origin cells, negative coords (floor semantics), AABB spanning 2x2 cells, circle with r smaller than cellSize.
  - [x] Migrate Asteroids: replace its local `cellOf` with `cellOfPoint` (imported).
  - [x] Migrate Platformer: replace its local `cellOf` + `cellsForAabb` with the imports.

- [x] **D. `simpleComponent<T>` helper**
  - [x] Add to `packages/ecs/src/component-store.ts` (or a sibling) a helper:

    ```ts
    simpleComponent<T extends { [K in keyof T]: number | boolean | string }>(
      name: string,
      schema: { readonly [K in keyof T]: 'number' | 'boolean' | 'string' },
      options?: { requires?; version?; migrations? },
    ): ComponentDef<T>
    ```

    Auto-generates `serialize` (shallow copy of the schema keys) and `deserialize` (validates each field via `asNumber`/`asBoolean`/`asString`).
  - [x] Keeps `requires`, `version`, `migrations` configurable via an optional third argument.
  - [x] Unit tests: round-trips known values, rejects wrong types, preserves extra fields never (strict to schema).
  - [x] Migrate each prototype's `components/*.ts` files where applicable (Snake: position, direction; Asteroids: position, velocity, rotation, lifetime, radius, rock-tier; Platformer: position, velocity, aabb, grounded, coin-value). *Components with custom logic (e.g. nested objects, enum narrowing) stay hand-written.*

- [x] **E. `EcsWorld.endOfTick()`**
  - [x] Add `endOfTick(): void` method: `this.flushDestroys(); this.lifecycle.flush();`.
  - [x] Document the ordering invariant (flushDestroys first, so lifecycle subscribers see the final entity set).
  - [x] Unit test: queueing a destroy + subscribing to lifecycle shows correct ordering.
  - [x] Migrate prototypes that currently call both flushes manually to call `endOfTick()` once.
  - [x] `TickRunner` untouched (it already sequences these internally).

- [x] **Documentation**
  - [x] Update `packages/ecs/docs/` docs for each new primitive (world.md, event-bus.md, spatial.md, component-store.md, README.md, extending-the-engine.md).
  - [x] Update each postmortem with a "Resolved in M2" marker appended at the bottom.
  - [ ] Update `packages/ecs/examples/README.md` to reflect the simpler migration patterns if any prose mentions the old hand-rolled approach.

- [x] **Validation**
  - [x] `npm run build` in roguelike — clean.
  - [x] `npm run build` in each of the three example prototypes — clean, sizes not larger than pre-change.
  - [x] `npm test` — 755+ tests pass (new unit tests add to the count).
  - [x] `npm run lint` — 0 new errors.

- [x] **Peer review**
  - [x] Submit to `runSubagent` for structured review covering correctness, API shape, test coverage, and any missed promotion-bar violations (gaps we shouldn't have promoted).
  - [x] Fix all actionable findings.
  - [x] Re-review until LGTM.

- [ ] **Commits — one per gap**
  - Each gap (A, B, C, D, E) is implemented, tested, validated, peer-reviewed, and committed independently before the next one starts.
  - Each commit ticks its own subtask checkboxes in this plan *before* staging.
  - The plan file moves to `docs/plans/done/` only in the **last** commit (Gap E), after all five gaps are complete.
  - Commit subjects:
    - [x] `feat(ecs): FixedIntervalTickSource (M2-A)` — 139bb8c
    - [x] `feat(ecs): EcsWorld.clearAll (M2-B)` — b3c369c
    - [x] `feat(ecs): spatial projection utilities (M2-C)` — 93a3907
    - [x] `feat(ecs): simpleComponent helper (M2-D)` — ceebeec
    - [ ] `feat(ecs): EcsWorld.endOfTick (M2-E)` — final commit moving this plan to done/

## Non-goals

- Not promoting anything flagged borderline/deferred in the postmortems beyond the five above.
- Not touching `TickRunner`, `Scheduler`, `Query` shape.
- Not changing `HashGrid2D` internals.
- Not introducing new module boundaries other than `modules/spatial/projections`.

## Risks

- **`simpleComponent` type ergonomics.** TypeScript inference on schema-to-type mappings can be fiddly. If the generic inference is ugly, fall back to letting users pass both the type parameter and schema explicitly; don't ship a clever-but-awkward API.
- **`clearAll` lifecycle silence.** If a future consumer *wants* to observe clear events, we'll need a `{ emitEvents?: boolean }` option. Default to silent and document the escape hatch.
- **Interval drift** in `FixedIntervalTickSource` under tab-throttling. Document that `setInterval` is best-effort and time-critical simulations should build on `requestAnimationFrame` + an accumulator (future `FixedStepTickSource`).
