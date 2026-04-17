# ECS engine docs moved

The ECS engine documentation now lives alongside the engine package at
[`packages/ecs/docs/`](../../../packages/ecs/docs/).

This redirect exists because older plans and commit messages reference
`docs/technical/ecs/`. New content should go directly into
`packages/ecs/docs/`.
# ECS Engine Documentation

Project-agnostic ECS primitives in `src/ecs/`. These modules have
**zero imports from game-specific code** and can be reused in any project.

## Primitives

- [Component Store](component-store.md) — `ComponentDef<T>`, `TagDef`, `ComponentStore<T>`, `TagStore`, dev-mode validation
- [Query Builder](query.md) — fluent typed entity queries with tag filters
- [Scheduler](scheduler.md) — DAG-based system ordering with topological sort
- [Spatial Index](spatial-index.md) — hash grid for O(1) position lookups
- [Event Bus](event-bus.md) — generic queue-and-flush pub/sub system
- [Entity Templates](template.md) — declarative entity blueprints & `World.spawn()`
- [EcsWorld](world.md) — generic registry tying the primitives together

## Supporting Files

- `entity-id.ts` — `EntityId` type definition
- `validation.ts` — pure data validation helpers (asObject, asArray, asNumber, asString, asBoolean)
