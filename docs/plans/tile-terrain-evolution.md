# Tile & Terrain System Evolution

How the map/tile system should evolve to support upcoming Idea Box features,
without over-engineering the current simple dungeon.

---

## Current State

- `GameMap` is a dense 2D grid of `Tile` structs (`tiles[y][x]`)
- `Tile` stores gameplay state (`type`, `blocked`, `blocksSight`, `visible`,
  `explored`) plus visual state (`materialId`, `visualSeed`)
- 3 tile types: `Wall`, `Floor`, `StairsDown`
- Map generation: room-corridor algorithm with `carveRoom` / `carveTunnel`
- Terrain is **not** ECS — no entities for walls/floors
- This is standard and correct for a simple roguelike

## Why tiles aren't entities (and shouldn't be)

An 80×50 map = 4,000 tiles. Making each an entity would mean:

- 4,000+ entities with Position + Renderable + Blocker components
- 12,000+ component store lookups per render frame
- Spatial index bloated with static terrain
- ECS queries dominated by immovable tiles instead of interesting game objects

Dense grids are the right structure for terrain: O(1) access by `(x, y)`, cache-friendly iteration, trivial serialization.

## Hybrid strategy (recommended)

Keep the dense `Tile` grid for base terrain. Use **entities** for interactive tile features.

## Layer 1: Enrich the `Tile` struct (incremental)

Add fields to `Tile` as features demand them. No architectural change needed.

| New field | Type | Enables | Idea Box features |
|-----------|------|---------|-------------------|
| `materialId` | `TileMaterialId` string | Theme-aware rendering, material interactions | Dungeon themes/biomes |
| `lightLevel` | `number` (0–1) | Dynamic lighting, darkness rooms | Darkness mechanic |
| `durability` | `number \| null` | Destructible walls | Destructible terrain |
| `visualSeed` | `number` | Stable weighted sprite variation | Dungeon themes/biomes |
| `decoration` | `string \| null` | Explicit overlay details (moss, bloodstains) | Special rooms |

## Layer 2: Tile-feature entities (new concept)

Interactive objects that **occupy a tile** but are ECS entities with components.
They sit "on top of" a tile in the grid. Systems query them like any entity.

| Entity type | Components | Behavior | Idea Box features |
|-------------|-----------|----------|-------------------|
| **Trap** | Position, TrapDef (type, damage, detected, triggered) | Triggers on step; PER stat detects hidden ones | Environmental hazards, hidden traps |
| **Door** | Position, DoorDef (open, locked, keyId?) | Blocks movement/sight when closed; interactable | Special rooms |
| **Hazard zone** | Position, HazardDef (type, damagePerTurn, duration?) | Ongoing AoE damage (acid, fire, gas) | Environmental hazards |
| **Altar / Shrine** | Position, InteractableDef (type, used) | One-time interaction (bless, curse, heal) | Special rooms, shrines |
| **Chest** | Position, ContainerDef (locked, lootTable), Inventory | Interactable container | Treasure chests |
| **Fountain** | Position, InteractableDef | Drink for random effect | Special rooms |
| **Trapdoor** | Position, StairDef (direction, hidden, locked?) | Floor transition; can be hidden | Multi-floor navigation, trapdoors |

## Layer 3: Room metadata (lightweight)

`GameMap.rooms` already stores `Rect[]`. Extend to carry metadata:

```typescript
interface RoomMeta {
  rect: Rect;
  theme?: 'crypt' | 'library' | 'shrine' | 'trap-gauntlet';
  lightLevel?: number;
  spawned?: boolean;  // generation flag
}
```

This drives themed generation without touching the tile grid.

---

## Feature → Change mapping

Which Idea Box features need which layer:

| Idea Box feature | Layer 1 (Tile fields) | Layer 2 (Entities) | Layer 3 (Room meta) | Notes |
|---|---|---|---|---|
| Destructible terrain | `durability` | — | — | Wall takes damage → durability 0 → becomes Floor |
| Environmental hazards | — | Trap, Hazard entities | — | Entity on tile, queried by systems |
| Darkness mechanic | `lightLevel` | — | Room `lightLevel` | FOV radius modified by tile/room light |
| Trapdoors / hidden traps | — | Trap entities with `detected` flag | — | PER check reveals; stepping triggers |
| Dungeon themes / biomes | `materialId` | — | Room `theme` | Drives rendering + behavior (ice = slippery) |
| Special rooms | `decoration` | Altar/Shrine/Chest entities | Room `theme` | Hybrid: decor on tiles, interactables as entities |
| Crumbling floors | `durability` | — | — | Floor durability → 0 → becomes Pit (new TileType) |
| Fire traps / spikes | — | Trap entities | — | Trigger on step, deal typed damage |
| Acid pools | — | Hazard entities | — | Persistent AoE zone |
| Doors | — | Door entities | — | Block movement/sight; openable |

---

## New TileTypes needed (eventually)

```typescript
export const TileType = {
  Floor: 1,
  StairsDown: 2,
  StairsUp: 3,      // multi-floor navigation
  Wall: 0,
  Pit: 4,            // crumbling floor result; blocks movement, not sight
  ShallowWater: 5,   // slows movement
  DeepWater: 6,      // blocks non-flying; blocks sight: no
  Lava: 7,           // damage on step
} as const;
```

---

## Implementation order (when the time comes)

- [ ] **Phase 1**: Add tile-feature entity concept (TrapDef component + TrapSystem + `interact` action)
- [ ] **Phase 2**: Add `Door` entity with BlockerTag toggling + door rendering
- [ ] **Phase 3**: Add `durability` to Tile + DurabilitySystem for destructible walls
- [ ] **Phase 4**: Add `lightLevel` for darkness systems; `materialId` and `visualSeed` are already present for terrain rendering
- [ ] **Phase 5**: Add room metadata for themed generation
- [ ] **Phase 6**: Add `StairsUp` + multi-floor persistence (requires World rearchitecture)

Each phase is independent (except Phase 6 which depends on persistence work).
Implement as the corresponding gameplay feature is built.

---

## TileType Behavior Table

Each new TileType must define its block/sight/damage behavior explicitly.

| TileType | Blocks movement | Blocks sight | Damage on step | Special |
|----------|----------------|-------------|----------------|---------|
| Wall | Yes | Yes | — | Destructible if `durability` set |
| Floor | No | No | — | — |
| StairsDown | No | No | — | Triggers descend prompt |
| StairsUp | No | No | — | Triggers ascend prompt |
| Pit | Yes | No | — | Created when Floor durability → 0 |
| ShallowWater | No | No | — | Movement cost ×2 (requires speed/AP system) |
| DeepWater | Conditional | No | — | Blocks non-flying entities |
| Lava | No | No | Fire, per step | — |

---

## Serialization & Migration

Original `SavedMapTile` format: `{ type, explored }`. Current saves also include
`materialId` and `visualSeed`.

**Rule**: Every new Tile field must have a sensible default so old saves deserialize cleanly.

| New field | Default for old saves | Rationale |
|-----------|----------------------|-----------|
| `durability` | `null` (indestructible) | Walls without durability behave exactly as before |
| `materialId` | Inferred from type (Wall → `'basalt'`, Floor → `'flagstone'`, StairsDown → `'stairs'`) | Neutral default |
| `visualSeed` | Coordinate-derived deterministic seed | Preserves stable variant selection for old saves |
| `lightLevel` | `1` (fully lit) | Preserves current behavior: all tiles equally lit |
| `decoration` | `null` | No visual change |

Migration lives in `src/persistence/migrations.ts`. Each field addition bumps save version.
Layer 2 entities serialize through the existing `World.toJSON()` / `World.fromJSON()` path since they're
standard ECS entities with components.

---

## System Loop Architecture

New systems and where they fit in the scheduler DAG.

Current order: `PlayerAction → AI → FOV → Render`

```
PlayerAction → DoorSystem → TrapSystem → HazardSystem → AI → FOV → Render
                                                          ↑
                                                   DurabilitySystem
```

| System | runAfter | Purpose |
|--------|----------|---------|
| DoorSystem | PlayerAction | Open/close/unlock doors; update tile.blocked + blocksSight |
| TrapSystem | DoorSystem | Check if any entity stepped on a trap this turn; emit damage/effects |
| HazardSystem | TrapSystem | Apply per-turn AoE damage for hazard zones |
| DurabilitySystem | AI | Decay damaged tiles; convert Wall→Floor or Floor→Pit at durability 0 |

---

## Darkness & FOV Model (sketch)

Two layers of light, evaluated when FOV recomputes:

1. **Room light** (`RoomMeta.lightLevel`, 0–1): base ambient light for the room
2. **Tile light** (`Tile.lightLevel`, 0–1): per-tile override (e.g., torch on wall = 1.0 in dark room)

Effective FOV radius at a tile: `fovRadius × max(room.lightLevel, tile.lightLevel)`.

- `1.0` = full radius (current behavior)
- `0.0` = pitch black → radius 1 (always see your own tile)
- Intermediate values scale linearly

When `lightLevel` is `0` for the room and no tile overrides, the player sees only adjacent tiles
(radius 1). UI renders unseen tiles as solid black (not just fog-of-war grey).

Player with a `torch` item or `darkvision` racial trait would override `fovRadius` minimum.

---

## Rendering Layers

Order from back to front:

1. **Tile base** — glyph/sprite from `TileType` + `materialId`
2. **Tile variation** — stable weighted sprite selected from `visualSeed`
3. **Tile decoration** — overlay from `decoration` field (blood, moss)
4. **Layer 2 entities** — trap/door/hazard sprites via normal entity rendering
5. **Creature/item entities** — existing entity rendering (unchanged)

Doors when closed: render as entity glyph that visually replaces the floor beneath.
Traps when hidden (`detected: false`): not rendered; when detected: rendered as entity.

---

## Movement Collision (Layer 2 awareness)

Current `PlayerActionSystem` checks:

1. `map.isBlocked(nx, ny)` — tile-level
2. `world.getBlockingAt(nx, ny)` — entity-level (fighters with BlockerTag)

Layer 2 adds a third check: **tile-feature blocking**.
Door entities when closed must also block movement. Two approaches:

**Option A (recommended)**: Door entities get `BlockerTag` when closed, removed when opened.
`getBlockingAt()` already checks BlockerTag — zero code changes to movement logic.

**Option B**: Extend `map.isBlocked()` to also check spatial index for Door entities.
More coupled; not recommended.

---

## Component Design: Separate Defs (justified)

Use separate component defs (`TrapDef`, `DoorDef`, `HazardDef`, etc.) instead of
a single `TileFeatureDef` discriminated union.

**Rationale**:

- Query DSL works per-component: `world.query(TrapDef)` is direct; a discriminated union needs
  `.where(f => f.type === 'trap')` which bypasses index benefits
- Serialization: each ComponentDef has its own `serialize`/`deserialize` — clean separation
- Systems operate on one feature type at a time (TrapSystem queries TrapDef, DoorSystem queries DoorDef)
- Adding new feature types doesn't modify existing defs — open/closed principle
- Count is bounded: ~5-7 defs across the full game, not dozens

---

## Interaction Design (sketch)

How players interact with Layer 2 features:

| Feature | Trigger | Lifecycle | ActionType needed |
|---------|---------|-----------|-------------------|
| Trap | Automatic on step | hidden → detected → triggered → destroyed | None (passive) |
| Door | Explicit: bump into closed door = open attempt | closed → open (→ locked needs key) | `interact` or bump |
| Chest | Explicit: `interact` action while adjacent/on tile | locked/closed → opened → looted (→ empty) | `interact` |
| Altar/Shrine | Explicit: `interact` action | unused → used | `interact` |
| Fountain | Explicit: `interact` action | available → exhausted (after N uses) | `interact` |
| Hazard zone | Automatic per turn while standing in it | persistent or duration-based | None (passive) |

A single new `interact` ActionType would cover all explicit interactions.
The interaction system delegates to the entity's component type.

---

## Dependencies & Phasing Notes

- **StairsUp / multi-floor**: Requires World + persistence rearchitecture (floor storage,
  multi-map serialization, enemy pausing). Defer to after Layers 1-2 are stable.
  Reordered to Phase 5-6 instead of Phase 1.
- **PER-based trap detection**: Depends on Expanded Attributes plan. Until then, use a
  simpler rule (e.g., traps within 2 tiles of player have 50% detection chance per turn).
- **Movement cost (ShallowWater)**: Requires speed/AP system. Defer tile type until that exists.

---

## What NOT to do

- Do **not** convert all tiles to entities — the performance and complexity cost is not worth it
- Do **not** add fields to `Tile` preemptively — add them when a feature needs them
- Do **not** create a single generic "TileFeature" component — use specific defs for query and serialization clarity
- Do **not** implement StairsUp before multi-floor persistence is designed
