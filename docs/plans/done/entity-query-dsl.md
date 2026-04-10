# Entity Query DSL (Architecture Roadmap 1.2)

> Fluent query builder for typed component iteration with tag filters.

## Problem

- Systems manually iterate stores and cross-reference with ad-hoc `if` checks
- AI system: `for (const id of world.ais.keys()) { if (world.dead.has(id) || world.players.has(id)) continue; ... }`
- Renderers: `for (const [id, pos] of world.positions) { const r = world.renderables.get(id); if (!r) continue; ... }`
- Adding filters duplicates logic everywhere

## Design

- **New file: `src/ecs/query.ts`** — project-agnostic QueryBuilder class
- **API:** `world.query(PositionDef, FighterDef).without(world.dead).run()` → `[EntityId, Position, Fighter][]`
- **Intersection:** Iterate smallest store, check all others have the entity
- **Tag filters:** `.without(TagStore)` excludes, `.withTag(TagStore)` requires
- Typed overloads on World for 1-4 component defs
- QueryBuilder takes ComponentStore/TagStore instances (not defs), World resolves

## Tasks

- [x] Create `src/ecs/query.ts` — QueryBuilder class with run/first/count + iterator
- [x] Add store resolution and query() overloads to World
- [x] Migrate AI system to use query DSL
- [x] Migrate renderers to use query DSL
- [x] Update docs
- [x] Verify build + peer review
