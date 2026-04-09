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

## 2. System Registration

Replace ad-hoc system calls in `engine.update()` with a formal system loop. The engine should maintain an ordered list of systems and tick them in sequence.

### Design

- Create a `System` interface: `{ name: string; update(world: World, context: SystemContext): void }`
- `SystemContext` provides shared read-only data: `playerId`, `map`, `log`, `dungeonLevel`
- World or Engine owns a `systems: System[]` array
- `engine.update()` becomes: iterate systems in order, call `system.update()`
- Extract existing logic into discrete systems:
  - `PlayerInputSystem` — processes queued input, moves player, attacks
  - `AISystem` — wraps existing `processAI()` loop
  - `FOVSystem` — wraps `computeFOV()` call
  - `RenderSystem` — wraps `renderer.render()` call
- Turn order: PlayerInput → AI → FOV → Render

### Subtasks

- [ ] Define `System` interface and `SystemContext` type
- [ ] Create `PlayerInputSystem` (extract from `engine.handleAction`)
- [ ] Create `AISystem` (extract from `engine.processEnemies`)
- [ ] Create `FOVSystem` (extract from `engine.update` FOV call)
- [ ] Create `RenderSystem` (extract from end of `engine.update`)
- [ ] Add system registration to Engine (`addSystem`, `systems` array)
- [ ] Replace procedural `update()` with system loop
- [ ] Verify turn order and gameplay unchanged
- [ ] Peer review
- [ ] Update docs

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

- [ ] Define `GameEvent` union type and individual event interfaces
- [ ] Create `EventBus` class with `emit`, `on`, `off`, `flush`
- [ ] Attach `EventBus` to `World`
- [ ] Emit `EntityDied` from combat system
- [ ] Emit `EntityMoved` from player/AI movement
- [ ] Emit `DamageTaken` from `meleeAttack`
- [ ] Emit item events from engine pickup/use
- [ ] Convert message log additions to event listeners
- [ ] Verify no behavioral changes
- [ ] Peer review
- [ ] Update docs

## Order of implementation

1. ~~Component Stores~~ — **done**
2. System Registration — next
3. Event Bus — after system registration (events flow between registered systems)

Each improvement builds on the previous one. System registration creates the formal loop that the event bus will hook into.
