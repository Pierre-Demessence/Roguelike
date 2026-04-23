# ECS Engine Bootstrap Wave — Top 6 Modules

## Goal

Accelerate engine evolution without waiting for many internal prototypes by
shipping six high-value modules or module improvements that are either already
proven in the roguelike, strongly canonical in game-engine practice, or both.

## Inputs

This plan is derived from:

- docs/roadmap/ecs-postmortem-additions-audit.md
- docs/roadmap/ecs-module-backlog.md
- packages/ecs/docs/extending-the-engine.md

## Selected Scope (Top 6)

1. modules/save
2. modules/grid-based (visibility slice)
3. modules/scene-transition (minimal slice)
4. PointerState raw viewport coordinates
5. modules/input shared-provider ownership split
6. registryComponent helper

## Promotion Basis and Override Record

This wave intentionally applies a pre-1.0 bootstrap posture: when evidence is
strong and coupling is low, promote with one real internal pain signal plus
external canon instead of waiting for multiple internal consumers.

| Item | Roadmap default | Bootstrap decision for this wave | Evidence used now | Validation after ship |
|---|---|---|---|---|
| modules/save | Path A or Path B | Promote now (Path B) | Full roguelike implementation plus broad engine canon | Roguelike migrates cleanly and API stays minimal |
| modules/grid-based (visibility slice) | Path A | Promote now (Path B-style bootstrap) | Existing LOS/FOV implementation plus broad roguelike canon | Reusable predicate API with stable tests and no game-specific imports |
| modules/scene-transition | Path B precursor noted | Promote minimal slice now | Existing pendingTransition plus transfer behavior in roguelike | Transition queue and transfer helper migrate without semantic drift |
| PointerState viewport coordinates | Path A | Promote now (small additive API) | Concrete card-battler pain plus stable browser semantics | Existing x and y behavior remains compatible |
| Input shared-provider ownership split | Path A | Promote now (ownership correctness) | Known local-multiplayer and hot-swap pressure | Multiple input states can share one provider safely |
| registryComponent helper | Path A | Promote now (recurring pattern capture) | Repeated registry-backed definition references | Two or more component stores adopt helper without custom glue |

## Priority Rationale

1. Save, visibility, and scene-transition already have strong app-side
   implementations and clear extraction targets.
2. Pointer coordinates and input ownership are small, high-leverage API
   improvements that reduce friction before input complexity increases.
3. registryComponent captures a recurring pattern before duplicated ad-hoc
   variants spread across consumers.

## Dependency and Phase Plan

### Phase 1 — Input and component primitives (low risk)

- PointerState raw viewport coordinates
- modules/input shared-provider ownership split
- registryComponent helper

Outcome:

- Input APIs support both projected and viewport-space pointer workflows.
- Input state lifecycle is decoupled from provider ownership.
- Registry-backed serialization helpers are standardized.

### Phase 2 — Grid-based visibility extraction (medium risk)

- modules/grid-based (visibility slice)

Dependencies:

- None required from Phase 1, but should reuse established module docs and test
  patterns.
- Trigger rationale for this wave: one real consumer already exists and the
   algorithm shape is strongly canonical across roguelike frameworks, so this is
   treated as a Path B-style bootstrap extraction.

Outcome:

- LOS and FOV algorithms become reusable engine modules with predicate-driven
  interfaces.

### Phase 3 — Persistence extraction (high value, medium-high risk)

- modules/save

Dependencies:

- Recommended after registryComponent so definition-backed components have a
  cleaner serialization path.

Outcome:

- ECS world serialization and migration pipeline becomes engine-owned.

### Phase 4 — Runtime world transitions (medium risk)

- modules/scene-transition (minimal only)

Dependencies:

- No hard dependency on modules/save, but both should align on world identity
  and transfer conventions.

Outcome:

- Tick-boundary transition queue and entity transfer helper are standardized.

## Dependency Rules (Hard vs Soft)

Hard ordering:

1. registryComponent helper lands before modules/save extraction.
2. modules/save API contract is defined before modules/scene-transition implementation.

Soft alignment:

1. PointerState coordinates and input ownership split can ship independently.
2. modules/grid-based visibility can proceed in parallel with Phase 1 once API contract is approved.
3. modules/scene-transition does not require modules/save to ship first, but both must share world identity and transfer conventions.

## Effort Estimates

| Item | Size | Estimate | Notes |
|---|---|---|---|
| PointerState raw viewport coordinates | S | 0.5 day | Small additive API and tests |
| Input ownership split | M | 1 day | Behavioral change in disposal semantics |
| registryComponent helper | M | 1 to 2 days | API shape plus serialization tests |
| modules/grid-based (visibility slice) | M | 1 to 2 days | Extract + adapt existing FOV and LOS |
| modules/save | L | 3 to 5 days | Serialization API, migrations, docs |
| modules/scene-transition | M | 1 to 2 days | Queue, apply hook, transfer helper |

### Estimate Assumptions and Contingency

Assumptions:

1. registryComponent V1 keeps a narrow API (definition id mapping only).
2. modules/grid-based V1 ships with LOS and one FOV algorithm, no advanced variants.
3. modules/save extraction reuses the current migration chain model.

Contingency:

1. If registryComponent exceeds 2 days due shape uncertainty, ship V1 minimal and defer advanced hooks.
2. If modules/grid-based visibility exceeds 2 days due coupling surprises, ship LOS-only first and defer additional algorithms.

## API Contract Summary

This section satisfies checklist item 1 by capturing the stable, intended API
surface for each selected item in this wave.

| Item | Contract summary |
|---|---|
| modules/save | Exposes `MigrationRegistry`, `SaveStorage`, `SaveEnvelope`, checksum helpers, and browser backends (`IndexedDBBackend`, `LocalStorageBackend`) under `@pierre/ecs/modules/save`. Consumers own blob schema, key naming, and policy. |
| modules/grid-based (visibility slice) | Exposes `bresenhamLine`, `hasLineOfSight`, `computeFieldOfView`, plus `Point` and `VisibilityGrid` under `@pierre/ecs/modules/grid-based`. The API is predicate-driven and map-agnostic. |
| modules/scene-transition (minimal slice) | Exposes `SceneTransitionQueue` and `transferEntities` under `@pierre/ecs/modules/scene-transition`. Queue is tick-boundary oriented; tag semantics remain game-owned. |
| PointerState raw viewport coordinates | `PointerProvider` now includes raw `clientX`/`clientY` alongside projected/world-space pointer coordinates, preserving existing behavior while exposing viewport-space input. |
| modules/input shared-provider ownership split | `InputState` supports shared-provider lifecycle with explicit ownership-safe unsubscription path (`unsubscribe`) without breaking existing disposal flow. |
| registryComponent helper | Exposes `registryComponent` for ID-backed component serialization/deserialization, reducing custom glue and standardizing registry-keyed component patterns. |

## Implementation Checklist

- [x] 1. Write and approve module-level API contracts for all six items.
- [x] 2. Implement PointerState raw viewport coordinates with backwards-compatible behavior.
- [x] 3. Implement shared-provider ownership split in modules/input.
- [x] 4. Implement registryComponent helper with serializer and deserializer hooks.
- [x] 5. Extract modules/grid-based visibility from roguelike LOS and FOV logic.
- [x] 6. Extract modules/save from roguelike world save-load and migration logic.
- [x] 7. Extract modules/scene-transition minimal slice (queue + apply + transfer).
- [x] 8. Add or update module READMEs with API examples and migration notes.
- [x] 9. Add unit tests per module, including edge cases and compatibility checks.
- [x] 10. Update roadmap docs with shipped status or revised defer reasons.

## Acceptance Criteria

1. Each selected item is available in packages/ecs/src/modules or equivalent
   core location with complete TypeScript types.
2. Existing consumer behavior remains stable after migration.
3. New module docs are published under packages/ecs/docs or module-level README
   files and linked from docs/INDEX.md.
4. Unit tests exist for each item and pass in CI.
5. Roadmap state reflects reality after each extraction.

## Out of Scope for This Wave

1. modules/render-dom
2. modules/asset-loader
3. modules/audio
4. modules/animation
5. 3D sibling modules
6. Rigid-body physics

## Exit Condition

This wave is complete when all checklist items are marked done and each module
is either shipped or explicitly deferred again with fresh rationale based on
implementation findings. If a second consumer appears mid-wave and contradicts a
proposed shape, re-evaluate that item before marking it done.
