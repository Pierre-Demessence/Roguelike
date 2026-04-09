# ECS Architecture

## Overview

The game uses an Entity-Component-System (ECS) pattern centered on a `World`
class that owns all component data. Entities are plain numeric IDs (`EntityId`);
components are stored in `Map<EntityId, Component>` stores; boolean flags are
`Set<EntityId>` tags.

## World Class (`src/core/world.ts`)

The single source of truth for all entity data.

### Component Stores

| Store | Type | Purpose |
|---|---|---|
| `positions` | `Map<EntityId, Position>` | Grid coordinates |
| `renderables` | `Map<EntityId, Renderable>` | Display info (glyph, color, name) |
| `fighters` | `Map<EntityId, Fighter>` | HP, MP, attributes, damage |
| `ais` | `Map<EntityId, AI>` | Monster behavior type |
| `items` | `Map<EntityId, ItemComponent>` | Consumable effects |
| `equippables` | `Map<EntityId, Equippable>` | Weapon/armor stats and slot |
| `inventories` | `Map<EntityId, Inventory>` | Carried item list |
| `equipments` | `Map<EntityId, Equipment>` | Equipped slot map |

### Tag Sets

| Set | Purpose |
|---|---|
| `players` | Marks the player entity |
| `blockers` | Entities that block movement |
| `dead` | Entities that have been killed |

### Key Methods

- `createEntity()` — allocates next ID, returns `EntityId`
- `destroyEntity(id)` — removes entity from all stores and tags
- `getBlockingAt(x, y)` — first live blocker at position (filters `dead`)
- `getItemsAt(x, y)` — all pickupable items at position (filters `dead`)
- `isOccupied(x, y)` — any live entity at position (filters `dead`)
- `transferPlayer(playerId, fromWorld)` — copies player + inventory +
  equipment across worlds (used for level transitions)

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

## Entity Factories (`src/core/entity.ts`)

All factories take `world: World` as first parameter and return `EntityId`:

- `createPlayer(world, position)` — creates player with fighter, inventory,
  equipment, and all 5 slots empty
- `spawnEnemy(world, template, position)` — from `EnemyTemplate`
- `spawnItem(world, template, position)` — from `ItemTemplate`

## Systems

The engine uses a formal **System Registration** pattern. Each system
implements a `System` interface and is ticked in order by the engine.

### System Interface (`src/types/system.ts`)

```typescript
interface System {
  readonly name: string;
  run(ctx: TurnContext): void;
}
```

`TurnContext` is a per-turn bag containing `world`, `playerId`, `map`, `log`,
`renderer`, `dungeonLevel`, `gameState`, `pendingAction`, and
`requestDescend` callback.

### Registered Systems (turn order)

| # | System | File | Purpose |
|---|--------|------|---------|
| 1 | PlayerAction | `src/systems/player-action.ts` | Dispatches pending action (move/attack/pickup/use/descend) |
| 2 | AI | `src/systems/ai.ts` | Iterates `world.ais`, calls `processAI` per enemy |
| 3 | FOV | `src/systems/fov.ts` | Recursive shadowcast from player position |
| 4 | Render | `src/systems/render.ts` | Delegates to `renderer.render()` |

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

- **`BaseRenderer`**: Shared logic — canvas init, viewport sizing, `render()`
  orchestrator, HUD bars, message log. Declares abstract `clear()`,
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

## Invariants

- Player entity always has: position, renderable, fighter, inventory, equipment
- Every entity has: position + renderable (at minimum)
- `Fighter.attributes` is always set on player and enemies (optional in type
  for extensibility, but always initialized by factories)
- Items removed from the floor have their position deleted (not on map,
  but still in inventory store)
- Equipment slots reference `EntityId | null` — equipped items exist in
  `equippables` and `renderables` but not in `positions`
