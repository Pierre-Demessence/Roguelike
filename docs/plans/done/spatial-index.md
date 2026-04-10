# Spatial Index (Architecture Roadmap 1.1)

> Add a spatial hash grid for O(1) position lookups instead of O(n) full-iteration scans.

## Problem

- `getBlockingAt()`, `getItemsAt()`, `isOccupied()` iterate ALL positions — O(n) per call
- AI phase calls `getBlockingAt()` once per enemy per turn — scales with enemy count
- Both renderers iterate all positions every frame
- Positions are mutated in-place (`pos.x = nx`) — no hooks to intercept

## Design Decisions

1. **Explicit `world.move(id, x, y)`** replaces direct `pos.x = nx; pos.y = ny` mutations.
   Updates both the position and the spatial index atomically. ~4 callsites to change.
   - Rejected: Proxy wrapping (fragile), per-frame rebuild (wasteful), getter/setter on Position (changes component shape).

2. **Spatial hash grid in `src/ecs/spatial.ts`** — project-agnostic.
   Key format: `"x,y"` string → `Set<EntityId>`.

3. **ComponentStore gains `onSet`/`onDelete` callbacks** so spawns/pickups/drops auto-update.

4. **World owns the index** — `world.spatial` public getter, auto-populated via hooks.

## Tasks

- [x] Create `src/ecs/spatial.ts` — SpatialIndex class (add, remove, move, getAt, getInRect, clear)
- [x] Add `onSet`/`onDelete` callbacks to ComponentStore in `src/ecs/component-store.ts`
- [x] Wire spatial index into World (`src/game/world.ts`): hooks, `move()`, rewrite 3 query methods
- [x] Replace direct position mutations with `world.move()` in `player-action.ts` and `ai.ts`
- [x] Update docs: `codebase.md`, `architecture.md`, `architecture-roadmap.md`
- [x] Verify: `npm run build`, grep for stray `pos.x =` mutations, manual test

## Relevant Files

- `src/ecs/spatial.ts` — NEW
- `src/ecs/component-store.ts` — add callbacks
- `src/game/world.ts` — wire index, add `move()`, rewrite queries
- `src/systems/player-action.ts` — replace direct mutation
- `src/systems/ai.ts` — replace direct mutation
- `src/game/game.ts` — `populateRoom()` benefits automatically
- `src/game/entity.ts` — spawns auto-tracked via `onSet`
- `src/persistence/save-load.ts` — deserialization auto-tracked via `fromSerialized()` → `set()`

## Scope

**Included:** SpatialIndex, ComponentStore callbacks, `world.move()`, rewritten queries, docs
**Excluded:** Viewport culling in renderers (separate task), `getInRadius()` (add when needed)

## Risks

- Save/load: Index auto-rebuilds from `onSet` during deserialization — no format change
- Level transitions: `destroyEntity()` fires `onDelete` → auto-cleanup
- Transfer between worlds: `transferEntity()` uses `positions.set()` → auto-tracked
