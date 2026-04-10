# ECS Architecture

## Overview

The game uses an Entity-Component-System (ECS) pattern centered on a `World`
class that owns all component data. Entities are plain numeric IDs (`EntityId`);
components are stored in typed `ComponentStore<T>` instances; boolean flags are
`TagStore` instances. Both are managed via a generic registration system.

## Generic Store Layer (`src/ecs/component-store.ts`)

- **`ComponentDef<T>`** — defines a component type: `name` (JSON key), optional `requires` (names of prerequisite components), `serialize`, `deserialize`.
- **`TagDef`** — defines a tag type: `name` (JSON key).
- **`ComponentStore<T>`** — typed wrapper over `Map<EntityId, T>` with the same API (get/set/delete/has/entries/keys/iterator).
- **`TagStore`** — typed wrapper over `Set<EntityId>` with the same API (add/delete/has/iterator).

Each component file in `src/components/` exports its `ComponentDef` alongside its type,
co-locating the data shape and its serialization logic.

To add a new component: define the interface + `ComponentDef` in a new file,
register it in World's constructor, and add a typed getter. ~5 lines total.

### Component Validation (dev-mode only)

`ComponentDef<T>` supports an optional `requires` array listing the names of
prerequisite component stores. In development builds (`import.meta.env.DEV`),
`World.registerComponent()` wires a `onValidate` callback on the store that
warns to console if a prerequisite is missing when `store.set(id, value)` is called.

Current declarations:

- `FighterDef` requires `positions`, `renderables`
- `AIDef` requires `positions`, `fighters`

In production builds, Vite eliminates the validation wiring entirely.

## World Class (`src/game/world.ts`)

The single source of truth for all entity data. Uses a generic registry
internally but exposes typed getters for backward compatibility.

### Component Stores

| Getter | Type | Purpose |
|---|---|---|
| `positions` | `ComponentStore<Position>` | Grid coordinates |
| `renderables` | `ComponentStore<Renderable>` | Display info (glyph, color, name) |
| `fighters` | `ComponentStore<Fighter>` | HP, MP, attributes, damage |
| `ais` | `ComponentStore<AI>` | Monster behavior type |
| `items` | `ComponentStore<ItemComponent>` | Consumable effects |
| `equippables` | `ComponentStore<Equippable>` | Weapon/armor stats and slot |
| `inventories` | `ComponentStore<Inventory>` | Carried item list |
| `equipments` | `ComponentStore<Equipment>` | Equipped slot map |

### Tag Sets

| Getter | Type | Purpose |
|---|---|---|
| `players` | `TagStore` | Marks the player entity |
| `blockers` | `TagStore` | Entities that block movement |
| `dead` | `TagStore` | Entities that have been killed |

### Key Methods

- `createEntity()` — allocates next ID, returns `EntityId`
- `destroyEntity(id)` — removes entity from **all** registered stores and tags (generic loop)
- `getBlockingAt(x, y)` — first live blocker at position (filters `dead`)
- `getItemsAt(x, y)` — all pickupable items at position (filters `dead`)
- `isOccupied(x, y)` — any live entity at position (filters `dead`)
- `transferPlayer(playerId, fromWorld)` — copies player + inventory +
  equipment across worlds (used for level transitions)
- `toJSON()` / `fromJSON()` — generic serialization: iterates all registered
  component/tag defs, calling each def's `serialize`/`deserialize`

## Entity Lifecycle

```
createEntity() → populate stores → alive
                                      ↓
                              kill() in combat
                                      ↓
                              dead set + blockers removed + AI removed
                              renderable mutated to corpse
                                      ↓
                              corpse persists until level change
                                      ↓
                              new World created → old world GC'd
```

Dead entities stay in `positions` and `renderables` (they render as corpses).
They are filtered out of `isOccupied()`, `getBlockingAt()`, and
`getItemsAt()`. On level transition, a fresh `World` is created
and only the player + inventory are transferred.

## Entity Factories (`src/game/entity.ts`)

All factories take `world: World` as first parameter and return `EntityId`:

- `createPlayer(world, position)` — creates player with fighter, inventory,
  equipment, and all 5 slots empty
- `spawnEnemy(world, template, position)` — from `EnemyTemplate`
- `spawnItem(world, template, position)` — from `ItemTemplate`

## Systems

The engine uses a formal **System Registration** pattern. Each system
implements a `System` interface and is scheduled via a DAG-based scheduler.

### System Interface (`src/types/system.ts`)

```typescript
interface System {
  readonly name: string;
  readonly runAfter?: readonly string[];
  readonly runBefore?: readonly string[];
  run(ctx: TurnContext): void;
}
```

`TurnContext` is a per-turn bag containing `world`, `playerId`, `map`, `log`,
`renderer`, `dungeonLevel`, `gameState`, `pendingAction`, and
`requestDescend` callback.

### System Scheduler (`src/ecs/scheduler.ts`)

A **DAG-based scheduler** that topologically sorts systems based on declared
dependencies. Lives on `Game.systems` as `Scheduler<TurnContext>`.

- Systems declare `runAfter` / `runBefore` arrays (other system names).
- Kahn's algorithm with stable insertion-order tiebreaking.
- Lazy build: auto-sorts on first iteration; invalidated by `add()`/`remove()`.
- Cycle detection with clear error messages.
- `Scheduler` is iterable — Game iterates manually to handle mid-tick world swaps.

### Registered Systems (turn order)

| # | System | File | runAfter | Purpose |
|---|--------|------|----------|---------|
| 1 | PlayerAction | `src/systems/player-action.ts` | — | Dispatches pending action (move/attack/pickup/use/descend) |
| 2 | AI | `src/systems/ai.ts` | PlayerAction | Iterates `world.ais`, calls `processAI` per enemy |
| 3 | FOV | `src/systems/fov.ts` | AI | Recursive shadowcast from player position |
| 4 | Render | `src/systems/render.ts` | FOV | Delegates to `renderer.render()` |

## Spatial Index (`src/ecs/spatial.ts`)

A **hash grid** that enables O(1) position lookups instead of O(n) full-iteration scans.
Lives on `World.spatial`.

### How It Works

- `Map<"x,y", Set<EntityId>>` — each cell key maps to the set of entities at that position.
- Auto-maintained via `ComponentStore.onSet` / `onDelete` callbacks on the position store.
- `world.move(id, x, y)` atomically updates the position component and spatial index.
- Query methods (`getBlockingAt`, `getItemsAt`, `isOccupied`) use `spatial.getAt(x, y)` then filter by tags.

### API

- `getAt(x, y)` — returns all entity IDs at a position (O(1))
- `getInRect(x1, y1, x2, y2)` — returns entities in a rectangular area (for viewport culling)
- `add(id, x, y)` / `remove(id, x, y)` / `move(id, oldX, oldY, newX, newY)` — mutation methods (used by hooks)

## Entity Query DSL (`src/ecs/query.ts`)

A **fluent query builder** for typed component iteration with tag filters.
Lives on `World.query()`.

### How It Works

- `world.query(PositionDef, FighterDef)` resolves defs to stores via an internal
  `storeByName` map, returns a `QueryBuilder<[Position, Fighter]>`.
- QueryBuilder iterates the **smallest** store for intersection efficiency,
  then checks all other stores have the entity.
- `.without(tagStore)` excludes entities present in a TagStore.
- `.withTag(tagStore)` requires entities to be present in a TagStore.

### API

- `world.query(Def1, Def2, ...)` — typed overloads for 1-4 component defs
- `.without(...TagStore[])` — exclude entities with tag
- `.withTag(...TagStore[])` — require entities with tag
- `[Symbol.iterator]()` — yields `[EntityId, ...Components]` tuples
- `.run()` — collect to array
- `.first()` — first matching tuple or undefined
- `.count()` — count matches without allocating

### Example

```typescript
for (const [id, pos, fighter] of world.query(PositionDef, FighterDef).without(world.dead)) {
  // pos: Position, fighter: Fighter — fully typed
}
```

## Event Bus (`src/ecs/event-bus.ts`)

A **queue-and-flush** pub/sub system that decouples event producers from
consumers. Lives on `World.events`.

### How It Works

1. Systems call `world.events.emit(event)` during their turn — events queue.
2. After all systems run, `engine.runSystems()` calls `world.events.flush()`.
3. Flush dispatches each queued event to registered handlers, then clears the queue.

This avoids mid-tick side effects: all game state mutations from systems
complete before any event handler runs.

### Generic Typing

Handlers receive narrowed event types via a `EventMap` mapped type:

```typescript
bus.on('DamageTaken', (event) => {
  // event is DamageTakenEvent, not GameEvent
});
```

### Event Types (`src/types/events.ts`)

| Event | Key Fields | Emitted By |
|-------|-----------|------------|
| `EntityMoved` | `entityId`, `fromX/Y`, `toX/Y` | player-action, ai |
| `DamageTaken` | `attackerName`, `defenderName`, `damage`, `hitRoll`, `targetEv` | combat |
| `AttackMissed` | `attackerName`, `defenderName`, `hitRoll`, `targetEv` | combat |
| `EntityDied` | `entityId`, `killerId`, `entityName` | combat |
| `ItemPickedUp` | `entityId`, `itemId`, `itemName` | player-action |
| `ItemUsed` | `entityId`, `itemId`, `itemName`, `effect` | player-action |
| `LevelChanged` | `newLevel` | engine |

### Combat Log Listener (`src/game/combat-log-listener.ts`)

Bridges events to the `MessageLog`. Subscribes to `AttackMissed`,
`DamageTaken`, and `EntityDied`, formatting them into the same colored
messages the old direct-call code produced.

### Lifecycle on Descend

When the player descends, a new `World` is created. The engine preserves the
EventBus by transferring the reference: `newWorld.events = oldWorld.events`.
All listener registrations survive level transitions.

### Turn Flow

```
keydown → mapKeyToAction → pendingAction set → runSystems()
  ├─ PlayerActionSystem consumes pendingAction
  ├─ AISystem processes enemies (skipped if player dead)
  ├─ FOVSystem recomputes visibility
  └─ RenderSystem draws frame
→ death check → state update
```

### Level Transition (Descend)

When the player descends stairs, `PlayerActionSystem` calls
`ctx.requestDescend()`. The engine's `handleDescend()` callback creates a
new `World` and `GameMap`. After `handleDescend` returns, `runSystems()`
detects the world reference changed and rebuilds `TurnContext` so
subsequent systems (FOV, Render) operate on the new level.

### Standalone Logic Functions

These are utility functions that systems call — not systems themselves:
| Combat | `src/mechanics/combat.ts` | `computeCombatStats(world, entityId)`, `meleeAttack(world, atkId, defId, log, atkStats, defStats)` |
| AI | `src/systems/ai.ts` | `processAI(world, entityId, playerId, map, log)` |
| FOV | `src/systems/fov.ts` | `computeFOV(cx, cy, range, isBlocked)` — pure, no World dependency |

## Rendering

The renderer uses a **Template Method** pattern with an abstract base class
and two concrete implementations.

### Class Hierarchy

```
BaseRenderer (abstract)  — src/rendering/base-renderer.ts
├── AsciiRenderer         — src/rendering/ascii-renderer.ts
└── TileRenderer          — src/rendering/tile-renderer.ts
```

- **`BaseRenderer`**: Shared logic — canvas init, viewport sizing (full viewport),
  `render()` orchestrator. Declares abstract `clear()`,
  `renderMap()`, `renderEntities()`.
- **`AsciiRenderer`**: Monospace glyphs with character-centering offsets.
- **`TileRenderer`**: Pre-rendered sprites via `tiles.ts`, with glyph fallback
  for entities without a sprite.

### Toggle Mechanism

The engine holds both renderer instances and swaps the active reference on
F5 (both share the same canvas and identical viewport dimensions):

```
engine.asciiRenderer  ──┐
                        ├─→ engine.renderer (active)
engine.tileRenderer   ──┘
```

### UI Layer Strategy

**Decision: Canvas for game world, HTML/CSS floating panels for interactive UI.**

The canvas handles the game map viewport (full viewport width/height). All UI
surfaces — status, inventory, message log, menus, modals, settings — are
HTML/CSS elements in a `pointer-events: none` overlay layer (`#ui-root`).
Each `FloatingPanel` has `pointer-events: auto` so clicks pass through
gaps to the canvas.

**Floating Panel System** (`src/ui/panel-manager.ts` + `src/ui/components/FloatingPanel.tsx`):

- Panels are draggable (Pointer Events on title bar), resizable (edge/corner handles),
  collapsible, closable, with per-panel background opacity control.
- Panel state (x, y, w, h, open, collapsed, zIndex, bgOpacity) stored in a
  `Signal<Record<PanelId, PanelState>>`, persisted to localStorage with 500ms debounce.
- Z-index range: panels 1–9 (re-normalized at max), overlays 10+.
- Keyboard shortcuts: `i` (inventory), `c` (status), `` ` `` (message log) —
  handled in `panel-keys.ts`, separate from game input.
- HUD strip (`HudStrip.tsx`): always-visible, non-closable HP/MP/Depth bar at bottom.
- ARIA `role="dialog"` and `aria-label` on each panel for accessibility.

Rationale:

- **No duplication**: UI works identically in ASCII and Tile mode.
- **F5 toggle** only changes how the map renders; UI stays the same.
- **HTML/CSS** is better suited for scrollable lists, hover states, modals,
  focus management, and accessibility than canvas drawing.
- **Full-viewport canvas** gives maximum game view; panels overlay at user-chosen positions.
- Common pattern in browser roguelikes (Brogue CE web, DCSS webtiles).

## Invariants

- Player entity always has: position, renderable, fighter, inventory, equipment
- Every entity has: position + renderable (at minimum)
- `Fighter.attributes` is always set on player and enemies (optional in type
  for extensibility, but always initialized by factories)
- Items removed from the floor have their position deleted (not on map,
  but still in inventory store)
- Equipment slots reference `EntityId | null` — equipped items exist in
  `equippables` and `renderables` but not in `positions`
