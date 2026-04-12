# Game Architecture

## Overview

The game uses an Entity-Component-System (ECS) pattern centered on a `World`
class that owns all component data. Entities are plain numeric IDs (`EntityId`);
components are stored in typed `ComponentStore<T>` instances; boolean flags are
`TagStore` instances. Both are managed via a generic registration system.

For project-agnostic ECS engine primitives, see [ECS Engine Documentation](ecs/README.md).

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

All factories take `world: World` as first parameter and return `EntityId`.
They delegate to `world.spawn(template, overrides)` internally:

- `createPlayer(world, position)` — spawns from `PLAYER_TEMPLATE`
- `spawnEnemy(world, template, position)` — spawns from `EntityTemplate`
- `spawnItem(world, template, position)` — spawns from `EntityTemplate`

Content templates are defined in `src/content/` using builder functions
(`creature()`, `player()`, `consumable()`, `weapon()`, `armor()`) from
`src/content/builders.ts`. Race and class data live in `src/content/races.ts`
and `src/content/classes.ts`. See [Entity Templates](ecs/template.md).

### Race/Class System

Races (`src/content/races.ts`) define base attributes, HP/MP base values and
growth rates, glyph/color defaults, and a `classRestriction` (include/exclude
mode) controlling which classes are allowed. Classes (`src/content/classes.ts`)
are identity-only for now (no stat bonuses or abilities).

The `Fighter` component stores `raceId` (required) and `classId` (optional).
HP/MP are derived from race values via `deriveMaxHp(raceId, attrs, level)` and
`deriveMaxMp(raceId, attrs, level)`.

Enemy generation in `populateRoom()` is fully procedural: it builds all valid
race×class combinations and picks randomly from the pool.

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

### System Scheduler

See [ECS Scheduler](ecs/scheduler.md) for the engine primitive.

The game uses `Scheduler<TurnContext>` — systems declare `runAfter` /
`runBefore` via the `System` interface (which extends `SchedulableSystem<TurnContext>`).

### Registered Systems (turn order)

| # | System | File | runAfter | Purpose |
|---|--------|------|----------|---------|
| 1 | PlayerAction | `src/systems/player-action.ts` | — | Dispatches pending action (move/attack/pickup/use/descend) |
| 2 | AI | `src/systems/ai.ts` | PlayerAction | Iterates `world.ais`, calls `processAI` per enemy |
| 3 | FOV | `src/systems/fov.ts` | AI | Recursive shadowcast from player position |
| 4 | Render | `src/systems/render.ts` | FOV | Delegates to `renderer.render()` |

## Spatial Index

See [ECS Spatial Index](ecs/spatial-index.md) for the engine primitive.

World integrates the spatial index via `ComponentStore.onSet`/`onDelete`
callbacks on the position store. `world.move(id, x, y)` is the only way
to move entities — direct position mutation bypasses the index.

## Entity Query DSL

See [ECS Query Builder](ecs/query.md) for the engine primitive.

`World.query()` provides typed overloads (1-4 component defs) that resolve
defs to stores and return a `QueryBuilder`.

## Event Bus

See [ECS Event Bus](ecs/event-bus.md) for the engine primitive.

The game instantiates `EventBus<GameEvent>` on `World.events`.
Systems emit events during their turn; the engine flushes after all systems run.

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

## Material × Base Type System

Items are decomposed into two orthogonal axes:

- **Base Type** (`src/content/base-types.ts`): defines category, slot, glyph,
  base stats, and allowed materials. 22 types across 4 categories (weapon,
  armor, shield, accessory).
- **Material** (`src/content/materials.ts`): defines substance, color, stat
  modifiers, and compatible categories. 6 materials (wood, cloth, bone,
  leather, iron, steel).

### Stat computation

```
weapon.damageBonus = material.damageMod
armor.acBonus      = baseType.acBonus + material.acMod
armor.evBonus      = baseType.evBonus + material.evMod
shield.blockValue  = baseType.blockValue + material.blockValueMod
```

Shields are **block-only** — they have no AC or EV bonuses.

### Compatibility

Dual check: `material.categories.includes(baseType.category) && baseType.materials.includes(material.id)`. The material defines broad categories; the base type lists specific allowed materials.

### Item generation

`materialItem(baseTypeId, materialId)` in `src/content/builders.ts` validates compatibility, computes final stats, and returns an `EntityTemplate`. Display name = `{Material} {BaseType}` (e.g. "Iron Long Sword"). Glyph color from material, glyph char from base type.

Consumables (potions) bypass the material system and stay in `src/content/items.ts`.

## Invariants

- Player entity always has: position, renderable, fighter, inventory, equipment
- Every entity has: position + renderable (at minimum)
- `Fighter.attributes` is always set on player and enemies (optional in type
  for extensibility, but always initialized by factories)
- Items removed from the floor have their position deleted (not on map,
  but still in inventory store)
- Equipment slots reference `EntityId | null` — equipped items exist in
  `equippables` and `renderables` but not in `positions`
