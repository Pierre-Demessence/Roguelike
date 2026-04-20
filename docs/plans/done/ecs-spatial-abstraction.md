---
title: Spatial Abstraction — SpatialStructure interface + HashGrid2D module
created: 2026-04-20
status: done
priority: medium
tags: [ecs, engine-purity, spatial, refactor]
related:
  - docs/plans/ecs-engine-audit.md
  - docs/roadmap/general-purpose-ecs-roadmap.md
---

# Spatial Abstraction (M1) ✅ DONE

## Outcome

Shipped as planned in a single commit. Summary of what landed:

- **Core**: `packages/ecs/src/spatial-structure.ts` defines `SpatialStructure<TPos>` with `add`/`remove`/`move`/`queryAt`/`queryRect`/`queryNear`/`clear`. Queries return `Iterable<EntityId>`.
- **Module**: `packages/ecs/src/modules/spatial/hash-grid-2d.ts` — the previous `SpatialIndex` renamed to `HashGrid2D`, implements `SpatialStructure<{x,y}>`, keeps grid-specific extras (`getAt`, `findAt`, `findFirstAt`, `getInRect`) with dual-signature overloads for `add`/`remove`/`move`.
- **World**: `enableSpatial(def, structure?)` — default `new HashGrid2D()`. Internal `_spatial` is the interface type; `world.spatial` getter is typed as `HashGrid2D` for the default-backend convenience methods.
- **Exports**: `@pierre/ecs/spatial-structure` + `@pierre/ecs/modules/spatial`; main barrel re-exports `SpatialStructure`. Old `./spatial` subpath retired.
- **Tests**: 755/755 (+16) — contract test with a brute-force stub, `queryAt`/`queryRect`/`queryNear` suite on `HashGrid2D`, Pos-shape move test.
- **Docs**: `packages/ecs/docs/spatial.md` rewritten for the two-layer shape; `packages/ecs/docs/README.md` updated; audit + roadmap + module catalog ticked.

### Out of scope (as planned)

- Generic `TPos` on `EcsWorld` — deferred. 2D second impls (QuadTree continuous) drop in without EcsWorld changes; only a 3D pos-shape change would force it, and that also forces dropping the 2D-specific `world.move(id, x, y)` convenience — a proper separate commit then.
- Second implementation — ship when a real driver (Asteroids/physics prototype) needs it.

---

# Spatial Abstraction (M1)

Addresses roadmap item [M1 — Spatial](../roadmap/general-purpose-ecs-roadmap.md#m1-spatial)
and unblocks audit item [A7](./ecs-engine-audit.md#a7-generalized-spatial-wiring).

## Goal

Split the current grid-only `SpatialIndex` into:

- **Core interface**: `SpatialStructure<TPos>` — minimal universal shape every spatial backend implements.
- **Module implementation**: `HashGrid2D` — the current grid-based code, moved under `modules/spatial/` and renamed.

Same layering rule we used for M2 (ticks): **Core = interfaces + universal
machinery; Modules = concrete implementations.**

No behavior change for the roguelike — `HashGrid2D` remains the default
backend.

## Non-Goals

- No second implementation this round (no `QuadTree`, `SweepAndPrune`, etc.).
  Ship only when a real driver appears (prototype ladder).
- **No generic `TPos` on `EcsWorld` itself.** Deliberate. The spatial
  interface is already generic over `TPos`, so dropping in a second 2D
  backend (QuadTree with continuous `{x, y}`, Asteroids-style) requires
  **zero** `EcsWorld` changes. Genuine generalization is only forced when
  the pos SHAPE changes (`{x, y, z}` for 3D, `{min, max}` for AABBs) —
  and then it also forces dropping the 2D-specific `world.move(id, x, y)`
  convenience, which ripples through ~50 call sites. That's a proper
  separate commit when 3D actually arrives, not speculative work today.
  The key insight: **this isn't a refactor we'll redo later** — 2D impls
  slot in free; 3D forces a different API shape regardless.

## Design

### Interface (`packages/ecs/src/spatial-structure.ts`)

```ts
export interface SpatialStructure<TPos> {
  add(id: EntityId, pos: TPos): void;
  remove(id: EntityId, pos: TPos): void;
  move(id: EntityId, from: TPos, to: TPos): void;

  /** All entity IDs at `pos`, or empty iterable if none. */
  queryAt(pos: TPos): Iterable<EntityId>;

  /** All entity IDs within an axis-aligned rectangle (inclusive). */
  queryRect(min: TPos, max: TPos): Iterable<EntityId>;

  /**
   * All entity IDs within `radius` of `pos` (Euclidean, inclusive).
   * `radius` is in the same units as the position coordinates.
   */
  queryNear(pos: TPos, radius: number): Iterable<EntityId>;

  clear(): void;
}
```

**Return types are `Iterable<EntityId>`, not `Set` or `Array`** — minimum
contract every backend can satisfy without allocation. Lazy backends
(QuadTree, R-tree, BVH) yield without materializing. Consumers who need
`Set` semantics call `new Set(queryAt(pos))` explicitly. This avoids
leaking the "cells are sets" assumption of hash-grids into the engine
contract.

Rationale for the shape:

- `add`/`remove`/`move`/`clear` are the obvious mutation surface.
- `queryAt` (single-point), `queryRect` (AABB range), `queryNear` (radius)
  are the three query primitives every 2D/3D spatial backend ships.
  Covers the current grid use cases AND the collision-lookup needs every
  real-time prototype (Asteroids, platformer) will hit.
- Convenience predicate-filtered methods (`findAt`, `findFirstAt`) stay on
  `HashGrid2D` — they're thin wrappers over `queryAt` that every impl can
  replicate if useful, but aren't worth lifting into the interface yet.
- Predicate-filtered engine-level helpers (`findFirst` / `findAll`) already
  exist on `EcsWorld` (audit B6) and work against any `queryAt`, so callers
  that need filtering can use those.

### Implementation (`packages/ecs/src/modules/spatial/hash-grid-2d.ts`)

The current `SpatialIndex` class, renamed:

- Implements `SpatialStructure<{ x: number; y: number }>`.
- `queryAt(pos)` ≡ current `getAt(pos.x, pos.y) ?? []` (returns empty
  iterable when cell missing).
- `queryRect({x:x1,y:y1}, {x:x2,y:y2})` ≡ current `getInRect(x1,y1,x2,y2)`
  (generator, no array allocation).
- `queryNear(pos, radius)` — iterate grid cells in the bounding square
  `[pos.x-r, pos.x+r] × [pos.y-r, pos.y+r]`, yield entities whose cell
  centers fall within `radius` (Euclidean). Callers that want
  AABB-rather-than-circle semantics use `queryRect`.
- Keeps existing convenience methods: `findAt`, `findFirstAt`, `getAt`,
  `getInRect` (game code uses these). They're grid-specific ergonomics,
  not part of the interface contract. `getAt` specifically retains its
  `ReadonlySet<EntityId> | undefined` return — callers on a grid who want
  `.has()` / `.size` semantics have them without allocation, and it's
  honest about the grid's internal Set-per-cell storage.
- Keeps the integer `add(id, x, y)` / `remove(id, x, y)` / `move(id, ox, oy, nx, ny)`
  overloads AS WELL AS the `TPos`-shaped ones required by the interface.
  (Dual-signature — the grid impl knows its pos is `{x, y}`, so accepting
  either spelling is zero cost and keeps the ~50 existing callers
  untouched.)

### World wiring (`packages/ecs/src/world.ts`)

- Replace `private _spatial = new SpatialIndex()` (constructed eagerly) with
  `private _spatial: SpatialStructure<{x:number;y:number}> | undefined`
  (constructed in `enableSpatial`).
- `enableSpatial(def, structure?)` — default `structure = new HashGrid2D()`.
- `get spatial(): HashGrid2D` — typed as the concrete class. Throws if
  `enableSpatial` hasn't been called. This preserves all current caller
  types. Game subclasses wanting a different backend can override the
  getter to return their custom structure (and narrow the type to their
  choice). That's a later concern — no subclass needs it today.
- `move(id, x, y)` stays on `EcsWorld` unchanged — it only makes sense for
  integer `{x,y}` spatial. A continuous-space game would expose its own
  motion API on its subclass (or we generalize later).

### Exports

- `package.json`:
  - Add `./spatial-structure` subpath export (interface only).
  - Add `./modules/spatial` subpath export (`HashGrid2D`).
- Main barrel re-exports `SpatialStructure`, `HashGrid2D`.
- Remove `#spatial` path alias; update any internal imports
  (`packages/ecs/src/world.ts`, `packages/ecs/docs/README.md`).
- Back-compat shim? **No** — rename `SpatialIndex` → `HashGrid2D`
  everywhere (engine tests + one reference in `packages/ecs/src/world.ts`).
  Game code accesses `world.spatial` (typed), not the class directly, so
  the rename is contained.

### Tests

- Move `packages/ecs/src/spatial.test.ts` → `packages/ecs/src/modules/spatial/hash-grid-2d.test.ts`.
- Rename `SpatialIndex` → `HashGrid2D` inside.
- Add a small `spatial-structure.test.ts` exercising the interface via a
  trivial stub impl, to lock in the contract (parallel to how
  `tick-runner.test.ts` uses `StubSource`).
- Add a `queryAt` / `queryRect` test to `HashGrid2D` suite specifically
  (the interface methods, separate from the existing `getAt` / `getInRect`
  tests — both API surfaces stay public).

### Docs

- `packages/ecs/docs/README.md`:
  - Primitives section: mention `SpatialStructure<TPos>` interface next to
    the other core interfaces (ComponentDef, TickSource, …).
  - Modules section: add `modules/spatial/` entry, listing `HashGrid2D` as
    the current default and noting that `QuadTree`/`Octree` are planned
    per the roadmap.
- `docs/plans/ecs-engine-audit.md`: mark A7 links.
- `docs/roadmap/general-purpose-ecs-roadmap.md`: tick Step 3 in the
  migration path and add a ✅ DONE note to M1.

## Implementation Checklist

- [x] Create `packages/ecs/src/spatial-structure.ts` with the interface.
- [x] Create `packages/ecs/src/modules/spatial/hash-grid-2d.ts`
      (copy + rename current `spatial.ts`; add `queryAt`/`queryRect`/`queryNear`).
- [x] Create `packages/ecs/src/modules/spatial/index.ts` barrel.
- [x] Delete old `packages/ecs/src/spatial.ts`.
- [x] Update `packages/ecs/src/world.ts`:
      - Import from new paths.
      - Lazy construction of `_spatial` in `enableSpatial(def, structure?)`.
      - `spatial` getter typed as `HashGrid2D` (throws if not enabled).
- [x] Update `packages/ecs/package.json` subpath exports.
- [x] Update `packages/ecs/src/index.ts` barrel.
- [x] Move test file + rename class reference.
- [x] Add a `SpatialStructure` contract test (stub-impl based) — verifies
      the Iterable contract, empty-case, and basic add/remove/move/clear.
- [x] Add `queryAt` / `queryRect` / `queryNear` tests to `HashGrid2D` suite.
- [x] Update `packages/ecs/docs/README.md` (Primitives + Modules sections).
- [x] Update `docs/plans/ecs-engine-audit.md` A7 note if needed.
- [x] Update `docs/roadmap/general-purpose-ecs-roadmap.md` M1 + Step 3.
- [x] Validate: tests, build, lint.

## Commit Plan

Single commit — pure refactor, no behavior change, all-at-once lands cleanest:

```
refactor(ecs): extract SpatialStructure interface + move HashGrid2D to modules/spatial (M1)
```

Game code touches zero files — `world.spatial` still typed as the concrete
class. If the diff ends up bigger than expected, split engine + docs.

## Open Questions

None — all resolved during plan review:

- `queryAt` return type: **`Iterable<EntityId>`** (engine-first — minimum
  contract, zero-alloc for lazy backends). `HashGrid2D.getAt` keeps its
  `ReadonlySet | undefined` as a grid-specific extra.
- `queryNear`: **in scope** (every 2D/3D backend needs it; trivial to add
  now; first real-time prototype will need it immediately).
- Generic `TPos` on `EcsWorld`: **deferred** (only forced when pos SHAPE
  changes, i.e. 3D; 2D second impls drop in free).
