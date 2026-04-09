# ECS Architecture

## Overview

The game uses an Entity-Component-System (ECS) pattern centered on a `World`
class that owns all component data. Entities are plain numeric IDs (`EntityId`);
components are stored in `Map<EntityId, Component>` stores; boolean flags are
`Set<EntityId>` tags.

## World Class (`src/world.ts`)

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

## Entity Factories (`src/entity.ts`)

All factories take `world: World` as first parameter and return `EntityId`:

- `createPlayer(world, position)` — creates player with fighter, inventory,
  equipment, and all 5 slots empty
- `spawnEnemy(world, template, position)` — from `EnemyTemplate`
- `spawnItem(world, template, position)` — from `ItemTemplate`

## Systems

Systems are standalone functions that take `World` + context parameters.
No system owns data — all reads and writes go through `World` stores.

| System | File | Signature |
|---|---|---|
| Combat | `src/systems/combat.ts` | `computeCombatStats(world, entityId)`, `meleeAttack(world, atkId, defId, log, atkStats, defStats)` |
| AI | `src/systems/ai.ts` | `processAI(world, entityId, playerId, map, log)` |
| FOV | `src/systems/fov.ts` | `computeFOV(cx, cy, range, isBlocked)` — pure, no World dependency |

## Invariants

- Player entity always has: position, renderable, fighter, inventory, equipment
- Every entity has: position + renderable (at minimum)
- `Fighter.attributes` is always set on player and enemies (optional in type
  for extensibility, but always initialized by factories)
- Items removed from the floor have their position deleted (not on map,
  but still in inventory store)
- Equipment slots reference `EntityId | null` — equipped items exist in
  `equippables` and `renderables` but not in `positions`
