# World, Entities & Factories

## World Class (`src/game/world.ts`)

The single source of truth for all entity data. `World` is a thin game-specific
subclass of the engine's [`EcsWorld`](https://github.com/Pierre-Demessence/Entity-Cornponent-System-Engine/blob/main/docs/world.md) — the engine owns entity
id allocation, store registration, queries, templated spawn, serialization,
and spatial indexing, while this subclass:

- Registers every game component and tag in its constructor.
- Exposes typed `readonly` fields for each store/tag (e.g. `positions`,
  `fighters`, `players`).
- Calls `enableSpatial(PositionDef)` once so `world.move(id, x, y)` and
  `world.spatial` work.
- Adds game-semantics helpers (`getBlockingAt`, `getItemsAt`, `isOccupied`,
  `transferPlayer`).
- Owns the `events: EventBus<GameEvent>` queue (game-typed event bus).

### Component Stores

| Getter | Type | Purpose |
|---|---|---|
| `positions` | `ComponentStore<Position>` | Grid coordinates |
| `renderables` | `ComponentStore<Renderable>` | Display info (glyph, color, name) |
| `fighters` | `ComponentStore<Fighter>` | HP, MP, attributes, damage |
| `ais` | `ComponentStore<AI>` | Monster behavior type |
| `itemInfos` | `ComponentStore<ItemInfo>` | Universal item marker (category, description) |
| `itemEffects` | `ComponentStore<UsableItem>` | Consumable use-effects |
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

All factories take `world: World` as first parameter and return `EntityId`.
They delegate to `world.spawn(template, overrides)` internally:

- `createPlayer(world, position)` — spawns from `PLAYER_TEMPLATE`
- `spawnEnemy(world, template, position)` — spawns from `EntityTemplate`
- `spawnItem(world, template, position)` — spawns from `EntityTemplate`

Content templates are defined in `src/content/` using builder functions
(`creature()`, `player()`, `consumable()`, `weapon()`, `armor()`) from
`src/content/builders.ts`. Race and class data live in `src/content/races.ts`
and `src/content/classes.ts`. See [Entity Templates](ecs/template.md).

Race and class data are documented in [Race & Class System](../design/race-class.md).

### Builder functions (`src/content/builders.ts`)

Designer-friendly helpers that return `EntityTemplate`:

| Builder | Purpose |
|---------|---------|
| `creature(input)` | Builds fighter/renderable from race data, optional AI, validates class compatibility |
| `player(input)` | Builds fighter/inventory/equipment/renderable from race+class |
| `consumable(input)` | Wraps item effect into item + renderable |
| `weapon(input)` | Builds equippable (weapon stats) + renderable |
| `armor(input)` | Builds equippable (armor stats) + renderable |
| `shield(input)` | Builds equippable (shield stats) + renderable |
| `materialItem(baseTypeId, materialId)` | Generates equipment from base type + material combo |

Content authoring example:

```ts
creature({
  id: 'orc-warrior',
  name: 'Orc Warrior',
  raceId: 'orc',
  classId: 'warrior',
  aiType: 'basic',
})
```
