# ECS Architecture Improvements

Three incremental improvements to the entity-component-system architecture.

## 1. Component Stores (World Class) — DONE

Migrated from composite Entity interface to `World` class with `Map<EntityId, Component>` stores and `Set<EntityId>` tags. All systems, renderer, and engine now access data through World lookups.

- [x] Create `World` class with component stores + tag sets
- [x] Create `Inventory` and `Equipment` component interfaces
- [x] Rewrite entity factories (`spawnItem`, `spawnEnemy`, `createPlayer`)
- [x] Rewrite `engine.ts` — `world` + `playerId` replace entity arrays
- [x] Rewrite `combat.ts` — World-based signatures
- [x] Rewrite `ai.ts` — World-based signatures + bounds checks
- [x] Rewrite `renderer.ts` — iterate component maps
- [x] Remove `getBlockingEntityAt()` from `game-map.ts`
- [x] Delete `Entity` composite interface
- [x] Peer review + fix all critical/high issues
- [x] `tsc --noEmit` passes clean
- [x] Update/create architecture docs (ECS pattern, World invariants, entity lifecycle)
- [x] Update `docs/features.md` with ECS note
- [ ] Move this section to `docs/plans/done/` after commit

## 2. System Registration — DONE

Replace ad-hoc system calls in `engine.update()` with a formal system loop. The engine should maintain an ordered list of systems and tick them in sequence.

### Design

- Create a `System` interface: `{ name: string; run(ctx: TurnContext): void }`
- `TurnContext` provides shared context: `world`, `playerId`, `map`, `log`, `renderer`, `dungeonLevel`, `gameState`, `pendingAction`, `requestDescend`
- Engine owns a `systems: System[]` array
- `runSystems()` iterates systems in order, detects world changes (descend), rebuilds context
- Extract existing logic into discrete systems:
  - `PlayerActionSystem` — dispatches pending action (move/attack/pickup/use/descend)
  - `AISystem` — wraps existing `processAI()` loop
  - `FOVSystem` — wraps `computeFOV()` call
  - `RenderSystem` — wraps `renderer.render()` call
- Turn order: PlayerAction → AI → FOV → Render

### Subtasks

- [x] Define `System` interface and `TurnContext` type (`src/systems/types.ts`)
- [x] Create `PlayerActionSystem` (extract from engine action handling)
- [x] Create `AISystem` (extract from `engine.processEnemies`)
- [x] Create `FOVSystem` (extract from engine FOV call)
- [x] Create `RenderSystem` (extract from end of engine turn)
- [x] Add system registration to Engine (`addSystem`, `systems` array)
- [x] Replace procedural turn with system loop (`runSystems`)
- [x] Handle stale context on descend (world-reference check + rebuild)
- [x] Verify turn order and gameplay unchanged (`tsc --noEmit` + `npm run build`)
- [x] Peer review (LGTM — no critical issues)
- [x] Update docs (architecture, codebase, agent README)

## 3. Event Bus

Decouple systems via a publish/subscribe event bus. Systems emit events instead of calling each other directly (e.g., combat emits `EntityDied`, AI listens for `EntityDied` to stop chasing).

### Design

- Create `EventBus` class on `World`: `emit(event)`, `on(type, handler)`, `flush()`
- Events are queued per tick and flushed after all systems run (avoids mid-tick side effects)
- Event types (initial):
  - `EntityMoved { entityId, from, to }`
  - `EntityDied { entityId, killerId }`
  - `DamageTaken { entityId, amount, attackerId }`
  - `ItemPickedUp { entityId, itemId }`
  - `ItemUsed { entityId, itemId }`
  - `LevelChanged { newLevel }`
- Systems subscribe to relevant events and react on flush

### Subtasks

- [x] Define `GameEvent` union type and individual event interfaces
- [x] Create `EventBus` class with `emit`, `on`, `off`, `flush`
- [x] Attach `EventBus` to `World`
- [x] Emit `EntityDied` from combat system
- [x] Emit `EntityMoved` from player/AI movement
- [x] Emit `DamageTaken` from `meleeAttack`
- [x] Emit item events from player-action (pickup/use)
- [x] Convert combat message log additions to event listeners
- [x] Verify no behavioral changes (`tsc --noEmit` + `npm run build`)
- [x] Peer review (LGTM with minor suggestions, fixes applied)
- [x] Update docs

## Order of implementation

1. ~~Component Stores~~ — **done**
2. System Registration — next
3. Event Bus — after system registration (events flow between registered systems)

Each improvement builds on the previous one. System registration creates the formal loop that the event bus will hook into.
