# Map Generation Architecture — Research

Companion to [map-generation.md](map-generation.md). That doc covers *which*
generation algorithms exist and what they're good for. This doc covers
**how the data layers around those algorithms should be organized** so that
biomes, tiles, colors, and shapes compose cleanly instead of welding into
each other.

For **how generation steps stack without stomping each other** (composition
modes, ordering invariants, algorithm catalog with step contracts), see
the sibling [map-generation-pipeline.md](map-generation-pipeline.md).

## TL;DR — Five layers, not three

```text
┌─────────────────────────────────────────────────────────┐
│ 5. Population        monsters, items, traps, encounters │
├─────────────────────────────────────────────────────────┤
│ 4. Theme / Recipe    pipeline of steps + role→tile map  │  ← "biome"
├─────────────────────────────────────────────────────────┤
│ 3. Generators        BSP, CA, drunkard, prefab, …       │  ← shape producers
│    + abstract Roles  Wall, Floor, Surface, Door, …     │  ← what they emit
├─────────────────────────────────────────────────────────┤
│ 2. Tile catalog      gameplay tiles = (sprite,tint,props)│  ← "blue water tile"
├─────────────────────────────────────────────────────────┤
│ 1. Sprite catalog    visual atoms (1-bit white today)   │  ← rendering primitives
└─────────────────────────────────────────────────────────┘
```

Two non-negotiable separations:

- **Sprite ≠ Tile.** A sprite is dumb pixels. A tile is gameplay
  (`sprite`, `tint`, `passable`, `movementCost`, triggers, …). One
  sprite with many tints yields many tiles.
- **Generators emit Roles, not Tiles.** `CellularAutomata` writes
  `Role.Surface` (variant `'lava'`), not `Tile.Lava`. The theme decides
  what `Surface` becomes in this biome.

Why this matters: it lets us swap the tileset (1-bit white →
fully-coloured) without touching generators or themes, and lets us add a
new biome by writing one data entry instead of one new generator.

## Layer 1 — Sprite catalog

Already exists in `public/sprite-pack.json`. Each sprite declares whether
it can be tinted. Tiles consult that flag; the renderer enforces it.

```ts
// Conceptual shape (already largely present)
interface SpriteDef {
  id: string;                  // 'liquid_wave', 'rough_wall', …
  tintable: boolean;           // 1-bit white sprites: true
  // … atlas coords, animation, etc.
}
```

> **Naming note.** This doc uses `tintable` as the conceptual name. The
> current sprite pack schema (`public/sprite-pack.schema.json`,
> `src/rendering/sprite-config.ts`) calls the same flag
> `materialChromakey`. Treat them as 1:1 — `tintable` is the cleaner
> name and what new code should converge on; existing code keeps
> `materialChromakey` until renamed.

**Tileset portability.** If we replace the white tileset with a
pre-coloured one, we flip `tintable: false` on those sprites and either
drop the tint on the matching tiles or keep it as an overlay multiplier.
Generators and themes don't change.

### Autotiling lives in the sprite pack

"Tiles that connect" (corner/edge/T-junction wall sprites, water that
flows visually between adjacent tiles) is **a capability of the sprite
pack**, declared in pack data, not a property of tiles. A pack with
plain water sprites and a pack with 16-direction-aware water are
swappable without changing any tile or generator code.

This is deliberate: swapping the visual pack should be data-only.
Putting autotile config on `TileDef` would force code edits whenever
a pack's autotile capability differs.

The contract:

- A sprite pack JSON entry can declare an `autotile` block. If absent,
  the sprite renders as a single image regardless of neighbours.
- Tiles in Layer 2 reference a sprite key (`sprite: 'basalt_wall'`).
  They have **no autotile config of their own**.
- The renderer asks the pack: "given sprite key X at this cell with
  these neighbours rendering these sprite keys, which variant do I
  draw?" The pack's autotile data answers.
- Connection mode is `sameSprite` only: two adjacent cells autotile
  together iff they render the same sprite key (or the same family —
  see below).

```jsonc
// Sprite pack: autotile block on a sprite entry
{
  "id": "stone_wall_blob",
  "tintable": true,
  "autotile": {
    "mode": "sameSprite",        // connects to neighbours rendering this sprite
    "variants": { /* 16 or 47 sprites keyed by neighbour mask */ }
  }
}
```

#### Family memberships (when different sprite keys should autotile together)

If basalt walls and ice walls (different sprite keys) should still join
visually, the pack declares a **family** that groups sprite keys:

```jsonc
{
  "families": {
    "walls": ["basalt_wall_blob", "ice_wall_blob", "cut_stone_wall_blob"]
  }
}
```

A sprite entry referring to a family connects to any neighbour rendering
*any* sprite key in the family:

```jsonc
{
  "id": "basalt_wall_blob",
  "tintable": true,
  "autotile": { "mode": "family", "family": "walls", "variants": { … } }
}
```

#### Why same-sprite-different-tint can't share autotile by default

Water and lava tile defs both use the sprite key `liquid_wave` (just
different tints). Naively they'd autotile together — water's edges
would smoothly flow into lava. Usually that's wrong.

To get separate autotile groups, **packs that care about it ship
distinct sprite keys**:

```jsonc
// Fancy pack
{ "id": "liquid_wave_water", "autotile": { "mode": "sameSprite", "variants": … } }
{ "id": "liquid_wave_lava",  "autotile": { "mode": "sameSprite", "variants": … } }

// Simple pack
{ "id": "liquid_wave" }   // no autotile — both water and lava use this
```

Tile defs reference whichever sprite key the active pack provides. The
sprite-pack manifest declares aliases (`liquid_wave_water` aliases to
`liquid_wave` if the simple pack is loaded) so tile defs don't need to
know which pack is active.

#### Rule of thumb

- **Pack data describes pack capability.** Autotile, family memberships,
  variant tables.
- **Tile defs reference sprite keys.** Nothing else.
- **The renderer is the integrator.** It asks the pack for the right
  variant at draw time using neighbour comparison.

Well-trodden ground (Tiled, Godot, RPG Maker all do it the same way) —
just adopt it on the rendering side when we want it. The sprite-pack
schema needs an `autotile` block per sprite entry and an optional
top-level `families` map; nothing else changes.

## Layer 2 — Tile catalog

Today, `src/types/tile.ts` has a closed enum (`Floor / Wall / StairsDown`)
plus a small material palette for tinting. That's a good seed but too
narrow: there's no notion of liquids, hazards, movement cost, or
on-enter effects — and tile *kinds* are not data-extensible.

Target shape (pre-1.0 prototype rebuild — no migration, the current
map generator is throwaway test code):

```ts
type TileId = string & { __brand: 'TileId' };

interface TileDef {
  id: TileId;                  // 'water', 'lava', 'basalt_wall', 'oak_door'
  name: string;
  sprite: SpriteId;
  tint?: Color;                // optional; ignored if sprite not tintable
  darkTint?: Color;            // out-of-FOV variant (replaces current darkFgColor)

  // Gameplay
  passable: boolean;
  blocksSight: boolean;
  movementCost?: number;       // 1 = normal, >1 = difficult terrain (default agent cost;
                               //   per-agent overrides live on AI, not here)

  // Triggers — three slots covering when an effect fires.
  // See "Trigger semantics" below.
  onAttemptEnter?: TileEffect; // fires when an actor tries to enter, even if impassable
                               //   (chasm fall, alarm plate, stateless trap-tile)
  onEnter?: TileEffect;        // fires after entering (lava damage, slip)
  onTurn?: TileEffect;         // fires while standing on it (acid DoT, ignite over time)

  // Tile-swap action targets — for actions that transform this tile
  // into another (open door, dig, reveal secret, freeze, ignite).
  // The action system reads these; the tile itself is otherwise inert.
  opensTo?: TileId;            // 'oak_door_closed' → 'oak_door_open'
  revealTo?: TileId;           // 'secret_door' → 'oak_door_closed'
  digTo?: TileId;              // 'stone_wall' → 'cave_floor'

  flags?: TileFlag[];          // 'flammable', 'destructible', 'slippery', …
                               //   (V1 has no movement-capability flags — see
                               //   "Movement scope" below)
}
```

> **Autotiling is not on `TileDef`.** Whether a tile autotiles, and
> against what, is a property of the sprite pack — see Layer 1
> "Autotiling lives in the sprite pack". Two tiles using the same
> sprite key (or sprite keys in the same pack-declared family)
> autotile together; the tile def has nothing to say about it.

### Trigger semantics

Three triggers, each handling a distinct moment:

| Trigger | Fires when | Use cases |
|---|---|---|
| `onAttemptEnter` | An actor **tries** to step into the tile, regardless of `passable` | Chasm `'fall'` (impassable but still triggers), alarm plate, stateless trap-tile (pressure plate → fixed damage) |
| `onEnter` | An actor **successfully** entered (the tile is `passable` or capability-satisfied) | Lava damage, ice slip, water extinguish-fire |
| `onTurn` | An actor **stays** on the tile across turns | Acid DoT, fire-over-time ignition, regeneration pad |

A chasm with `passable: false, onAttemptEnter: 'fall'` correctly
damages anyone who tries to walk in, even though the move itself is
refused. A lava tile with `passable: true, onEnter: { effect: 'damage',
type: 'fire', amount: 8 }, onTurn: { effect: 'damage', type: 'fire',
amount: 4 }` deals heavy damage on entry and lower DoT while standing.

Tile-swap actions (open, reveal, dig) read `opensTo` / `revealTo` /
`digTo` directly — they're metadata on the tile, not effects. Keeping
them out of the trigger fields means a single tile can simultaneously
be damaging-on-enter *and* diggable, without the trigger system
confusing the two.

**Tiles are mutable at runtime.** Gameplay (dig wall, freeze lava, open
door, ignite bush) swaps `Tile.tileId` directly to a different
registered tile. That is the only mutation path. Any cached derived
state (pathfinding cost grids, FOV opacity grids, autotile mask
lookups) must be invalidated when a `tileId` changes. There is no
separate "tile state" slot.

Examples — one liquid sprite, five tiles:

```ts
defineTile({ id: 'water',  sprite: 'liquid_wave', tint: '#3a6fb0',
  passable: true,  movementCost: 2, blocksSight: false,
  onEnter: 'extinguishFire' })

defineTile({ id: 'lava',   sprite: 'liquid_wave', tint: '#d04018',
  passable: true,  movementCost: 3,
  onEnter: { effect: 'damage', type: 'fire', amount: 8 },
  onTurn:  { effect: 'damage', type: 'fire', amount: 4 } })

defineTile({ id: 'acid',   sprite: 'liquid_wave', tint: '#7fd040',
  passable: true,  movementCost: 2,
  onTurn:  { effect: 'damage', type: 'acid', amount: 4 } })

defineTile({ id: 'chasm',  sprite: 'liquid_wave', tint: '#202028',
  passable: false, blocksSight: false,
  onAttemptEnter: 'fall' })   // fires even though impassable

defineTile({ id: 'ice',    sprite: 'liquid_wave', tint: '#b8e8ff',
  passable: true, movementCost: 1, flags: ['slippery'] })
```

### Movement scope (V1)

This architecture has slots for movement capabilities (swimming, flying,
phasing) but **V1 ships with walking entities only**. Concretely:

- All actors (player, monsters, even visually-flying creatures like
  bats and bees) walk.
- Water, lava, acid are walkable tiles with on-enter / on-turn
  effects. There's no "swim" check — you just walk in and take damage.
- Chasm and any other genuinely impassable surface uses `passable:
  false` + `onAttemptEnter` for fall behaviour. Nobody bypasses these
  in V1.
- `flags` exists for non-movement properties (`'slippery'`,
  `'flammable'`, `'destructible'`); movement-capability flags
  (`'swimRequired'`, `'flightRequired'`) are deferred until V2 when
  capabilities land.

When capabilities are added later: pathfinding will check actor
capabilities against `flags` *before* applying `movementCost`, and
failed checks will make the tile impassable for that agent regardless
of the tile's base `passable`. The tile shape doesn't change.

Walls, floors, doors, stairs, decorations all live in the same registry.
**The registry is the single source of truth for what a tile *is*** — the
`Tile` instance on the map only needs `tileId + visible/explored +
visualSeed` (`visualSeed` is preserved from the current shape).

### Doors are tile pairs, not state-ful tiles

Doors fit the "mutate `tileId`" pattern: every door is two registered
tiles linked by an action.

```ts
defineTile({ id: 'oak_door_closed', sprite: 'door', tint: '#7a5128',
  passable: false, blocksSight: true })

defineTile({ id: 'oak_door_open',   sprite: 'door_open', tint: '#7a5128',
  passable: true,  blocksSight: false })
```

The "open door" action swaps `Tile.tileId` from one to the other. Same
pattern handles dig (`stone_wall → cave_floor`), freeze
(`water → ice`), ignite (`grass → fire_patch`), reveal-secret
(`secret_door → oak_door_closed`). No tile state slot needed.

Locked / broken doors are additional tile ids in the same chain.

### Migration from current `TileType` enum

- Keep current 3 enum values as registered tiles (`'flagstone_floor'`,
  `'basalt_wall'`, `'stairs_down'`).
- Existing material palette (`fgColor` / `darkFgColor` per material)
  becomes the initial `tint` / `darkTint` on those tile defs.
- `Tile.type` field becomes `Tile.tileId`. `Tile.materialId` is removed
  (material info is now baked into the tile def).
- `blocked` / `blocksSight` are derived from registry lookup at read
  time (or cached as denormalised fields if perf needs it, with
  invalidation on `tileId` swap).
- `defaultMaterialForTileType()` / `getTerrainMaterial()` / the
  `terrainMaterialTintSources()` API in `src/types/tile.ts` are
  deleted. Renderer code that consumed them is redirected at the tile
  registry directly (it can expose a `tintSources()` view if needed).

### Tile vs Entity — when is something a tile?

The model has two ways to put a thing on a cell, and the line between
them causes confusion every time it comes up (traps, chests, fountains,
fire, doors). One canonical rule:

> **Tile** = stateless, exactly one per cell, defined entirely by its
> `tileId` and the registry. Mutates only via `tileId` swap.
>
> **Entity** = stateful, many per cell allowed, defined by component
> data. Mutates freely.

The quick test: *can the thing be fully described by a registry entry,
or does it need per-instance data?*

Worked decisions:

| Thing | Tile or Entity? | Why |
|---|---|---|
| Wall, floor, water, lava, ice | Tile | No per-instance state |
| Door (open/closed/locked) | Tile | State = which `tileId` from the door chain |
| Stairs | Tile | Destination is theme/floor metadata, not per-instance |
| Chest | Entity | Per-instance inventory contents |
| Item on floor | Entity | Per-instance: which item, stack size |
| Corpse | Entity | Per-instance: which monster died, decay timer |
| Fountain (single-use) | Tile + tile-pair | `fountain_full` → `fountain_empty` via `opensTo` analogue |
| Fountain (refills, owned, cursed) | Entity | Per-instance state |
| Brazier (always lit) | Tile | No state |
| Brazier (extinguishable, fuel) | Entity | Charge / fuel counter |
| Fire patch (permanent) | Tile | Stateless |
| Fire (spreading, burns out) | Entity | Lifetime, fuel, spread rules |
| Pressure plate (single-shot, fixed damage) | Tile | `onAttemptEnter` + swap to triggered tile id |
| Crossbow trap (3 charges, then inert) | Entity | Per-instance charge counter |
| Player-deployed mine | Entity | Owner reference, arming state |
| Statue (decorative) | Tile | Stateless |
| Statue (breakable, has HP) | Entity | HP component |

Decoration overlays (Layer 3 `Decoration` role) are **always**
visual-only. Anything that does something at all — even a stateless
spike-floor that damages on enter — is a base tile, not a decoration.
The overlay channel renders on top of the base; it never substitutes
for it.

When in doubt: start as a tile. If you discover a state requirement,
promote to entity — the tile id stays as a marker (e.g. `floor`) and
the entity carries the gameplay.

## Layer 3 — Roles + Generators

### The Role vocabulary

Roles are **abstract semantic labels** that generators write into a
working buffer. Themes resolve them to concrete tiles. Keep this list
small and orthogonal — variants within a role are expressed as **tags**,
not as new roles.

```ts
type Role =
  | 'Wall'             // any wall
  | 'Floor'            // any walkable surface (dry default)
  | 'Surface'          // any non-floor walkable: water, lava, ice, spikes,
                       //   chasm, fire patch, grass, rubble — all themed via variant
  | 'Decoration'       // pebbles, bones, mushrooms — purely visual overlay
  | 'Door'
  | 'StairsUp'
  | 'StairsDown'
  | 'Vault'            // marker; concrete content from prefab payload

interface RoleCell {
  role: Role;
  variant?: string;        // 'natural' | 'structural' | 'water' | 'lava' | 'ice' | …
  tags?: ReadonlyArray<string>;  // optional metadata for L4 validation
                                  //   profiles and L5 populator filters.
                                  //   Distinct from `variant` (binding key).
  decoration?: {       // optional overlay — rendered as a second pass,
    role: 'Decoration'; //   no gameplay effect.
    variant?: string;
  };
}
```

The `decoration` field is the **overlay channel**. A `decorate_scatter`
step writes `decoration` on existing `Floor` / `Wall` cells without
overwriting their base role — so the floor under the moss is still
`Floor`, and pathfinding / theme binding for the base tile are
untouched. The renderer composites the decoration tile on top in a
second pass.

**`Surface` replaces both `Liquid` and `Hazard`.** The original split
was semantically muddy (lava is both; chasm is a hazard but not a
liquid; spikes are a hazard but neither). One role + variant avoids
double-binding the same tile.

`SecretDoor` is also gone — a secret door is just a `Wall` cell whose
theme binds it to a `secret_door_closed` tile that visually matches the
wall. The reveal action swaps `tileId` to `oak_door_closed`. Same
pattern as digging.

The generator emits `(Wall, variant: 'secret_door')` for the cells it wants
hidden; the theme binds the variant to the look-alike tile:

```ts
tileFor: {
  Wall: {
    structural:  'cut_stone_wall',
    natural:     'rough_basalt_wall',
    secret_door: 'secret_door_closed',   // looks identical to the wall it sits in
    default:     'rough_basalt_wall',
  },
  /* … */
}
```

The `secret_door_closed` tile def itself is just a wall (passable=false,
blocksSight=true) with `revealTo: 'oak_door_closed'` — the perception
action reads that field and swaps the tile. After reveal, the cell is
a standard door pair governed by `opensTo` / its closed counterpart.

Generators emit `(role, variant?)`. Themes bind tile per `(role, variant)` pair,
falling back to a `default` for the role. Examples of variant conventions
(by convention, not enforced):

| Role | Common variants |
|---|---|
| `Wall` | `'structural'` (rooms, vaults), `'natural'` (caves) |
| `Floor` | `'room'`, `'cave'`, `'corridor'` |
| `Surface` | `'water'`, `'lava'`, `'acid'`, `'ice'`, `'chasm'`, `'spikes'`, `'fire'`, `'grass'`, `'rubble'` |
| `Decoration` | biome-specific: `'bones'`, `'moss'`, `'ash'`… |

A few principles:

- **No biome leakage.** No `LavaTile`, no `IcePatch`. Themes own that.
- **Variants are how themes compose multiple surfaces.** Want water *and*
  lava on the same floor? Two `lake` steps with different variants,
  theme binds both via the variant-keyed map.
- **`Decoration` is purely visual.** It's the overlay channel; it can
  never affect gameplay. Anything that *does* something — even a
  stateless damage-on-enter floor — is a base tile or an entity per
  the [Tile vs Entity rule](#tile-vs-entity--when-is-something-a-tile)
  above. The `decorate_scatter` step exists only for free visual
  scatter (bones, moss, ash).
- **Roles are mutable across the pipeline.** Step 1 paints `Wall` /
  `Floor`; Step 2 stamps `Surface` on top of `Floor`; Step 3 punches
  `Door` into `Wall`. Order matters.
- **Multi-tile features (statue, 3-wide pit, altar) are prefab
  payloads or entities, not roles.** A prefab stamp internally lays
  down whatever cell pattern it wants (its footprint is opaque to the
  rest of the pipeline). Large interactive objects (a 2×2 statue you
  can break) are entities sitting on a `Floor` cell.
- **`Vault` is a generic prefab marker; it isn't read for connectivity.**
  The prefab carries its own internal cell layout and optional
  `tileForOverride`.

### Generators

Out of scope for this doc — see [map-generation.md](map-generation.md).
Contract recap: a generator is a function that takes a `RoleMap`, an RNG,
and parameters, and writes `RoleCell`s. It never knows or cares about
tiles, biomes, or rendering.

```ts
// Original sketch from this doc; the implementation plans rename
// this to `Generator` and move `params` into the context object
// (see docs/plans/layer3-role-pipeline.md and the contracts table
// in docs/plans/map-generation-overview.md):
interface GenStep<P = unknown> {           // → Generator (L3)
  id: string;
  apply(map: RoleMap, rng: RNG, params: P): void;  // → run(ctx)
}
```

Minimal contract for `RoleMap`:

- Bounded `width × height`; reads/writes outside bounds throw.
- Reading an unset cell returns `undefined`; the bind step treats
  unset cells as `Wall` by default (theme-overridable via a
  `unsetRole` field).
- Steps run in declared order; a step may read cells written by
  prior steps (this is how `lake` stamps `Surface` over `Floor`).
- Steps cannot fail-and-retry the pipeline. Validation
  ("connectivity, stairs reachable") runs as a final post-step that
  *can* signal regenerate.

## Layer 4 — Theme / Recipe

A theme is **a pipeline + a binding + population hooks + ambient style**.
Not "which algorithm" — algorithm choice lives inside the pipeline, and
most themes will use several stacked.

```ts
interface Theme {
  id: string;                     // 'dungeon', 'volcanic_caves', …
  displayName: string;

  // 1. Pipeline of generation steps with params (ordered)
  pipeline: ConfiguredStep[];

  // 2. Role → Tile binding (the colouring decision lives here)
  tileFor: Record<Role, TileBinding>;

  // 3. Validation profile — biome-specific success criteria
  //    (see "Validation profile" below). Optional; falls back to
  //    a global default profile.
  validation?: ValidationProfile;

  // 4. Population (layer 5 hooks)
  monsters: SpawnTable;
  loot: SpawnTable;
  prefabs?: PrefabId[];           // eligible vault stamps

  // 5. Ambient style (renderer hints, optional)
  ambient?: {
    globalTint?: Color;           // multiplied over everything
    fogTint?: Color;
    lightLevel?: number;          // 0..1
  };
}

interface ValidationProfile {
  // Reachability
  requireConnected?: boolean;             // all walkable cells in one region
  stairsReachable?: 'always' | 'unlessBlockedBy';
  blockedBy?: TileId[];                   // e.g. ['lava'] — stairs must be reachable
                                          //   from start without crossing these
  // Shape constraints (mostly maze-like biomes)
  minLoopCount?: number;
  maxDeadEnds?: number;
  // Density
  minWalkableRatio?: number;              // reject too-cramped maps
  maxWalkableRatio?: number;              // reject too-open maps
}

interface ConfiguredStep {
  step: GenStepId;                // references registered generator
  params: ScalableParams;          // see "Depth scaling" below
  weight?: number;                // for variants
}

// Tile binding: simple, weighted, variant-keyed, or any combination.
type TileBinding =
  | TileId                                     // 'lava'
  | WeightedTiles                              // [{ tile: 'a', weight: 70 }, …]
  | { default: TileId | WeightedTiles;         // variant-keyed map
      [variant: string]: TileId | WeightedTiles };

type WeightedTiles = { tile: TileId; weight: number }[];
```

Example of variant-keyed binding (the "water + lava in one biome" case):

```ts
tileFor: {
  Surface: {
    water:   'water',
    lava:    'lava',
    acid:    'acid',
    chasm:   'chasm',
    default: 'water',          // when generator emits Surface with no variant
  },
  Wall: {
    structural: 'cut_stone_wall',
    natural:    'rough_basalt_wall',
    default:    'rough_basalt_wall',
  },
}
```

### Binding resolution algorithm

```text
resolveTile(role, variant, binding):
  b = binding[role]
  if b is TileId          → return b                       // ungated
  if b is WeightedTiles   → return weightedPick(b)          // ungated, varied
  if b is VariantMap:
    entry = (variant !== undefined ? b[variant] : undefined) ?? b.default
    if entry is TileId          → return entry
    if entry is WeightedTiles   → return weightedPick(entry)
  throw 'unbound role'                                     // theme is invalid
```

A theme that omits a role used by its pipeline is a load-time error.
An ungated binding (bare `TileId` or bare `WeightedTiles`) ignores the
variant and applies uniformly.

`WeightedTiles` is the lever for *visual variation within a role*: a cave
floor that's 70% `cave_floor_a`, 25% `cave_floor_b`, 5% `cave_floor_mossy`
without needing any decorator step.

### Why themes own the binding

- Same `CA` step → caves theme renders moss-green; volcanic theme renders
  ash-grey; ice theme renders pale blue. Zero generator changes.
- Adding a new biome is a **single data entry**. No generator code, no
  tile registry changes (unless the biome introduces a genuinely new
  gameplay tile).
- Refactoring the cave generator (better algorithm, different params)
  upgrades all biomes that use it simultaneously.

### Depth scaling — parameterized biomes

"Floors 1–5 are caves, with more lava the deeper you go" is a real
requirement. Two pieces solve it:

#### 1. Floor schedule (top-level data)

> **Implemented** in `src/map/generation/floor-schedule.ts`. The
> shipped API uses `themeId` (matching the registry) instead of the
> `theme` key shown below, and `selectThemeForFloor(schedule, floor)`
> returns `{ themeId, localDepth }`. Branches/side schedules are not
> implemented; only the default linear schedule wired into
> `generateDungeon` exists today. See
> [docs/plans/done/floor-schedule.md](../../plans/done/floor-schedule.md).

A single ordered list mapping absolute floor → theme. The runtime
computes a **local depth** (0..1) for each entry: where in this
branch's range are we?

```ts
defineFloorSchedule([
  { range: [1, 5],   theme: 'caves' },     // floor 3 → localDepth = 0.5
  { range: [6, 10],  theme: 'dungeon' },
  { range: [11, 15], theme: 'volcanic' },
  { range: [16, 20], theme: 'frozen_caves' },
]);
```

Branches and side-areas are just additional schedules keyed by
`branchId`. Same mechanism.

#### 2. Scalable parameters in themes

Any numeric or numeric-tuple parameter in a pipeline step can be marked
as scalable. The runtime interpolates by `localDepth` at instantiation.

```ts
type Scaled<T> = T | { scale: [T, T] };   // [atLocalDepth0, atLocalDepth1]

// IMPORTANT: Layer 4's plan adopts a strictly simpler model than
// the lerp form above. L4 V0 implements only `ScalableNumber =
// { base, perDepth?, max?, min? }` for numeric SCALARS. It does
// NOT support tuple lerping — themes that need a scaled tuple
// (e.g. `sizeRange: [10,20]` at floor 1, `[40,100]` at floor 5)
// must decompose into two separate ScalableNumber fields
// (`sizeMin` + `sizeMax`). The full Scaled<T> lerp form above is
// documented as a possible future extension; not in V1.
// See docs/plans/layer4-theme-system.md.

defineTheme({
  id: 'caves',
  pipeline: [
    { step: 'cellular_automata',
      // L4 V0 form: scalar `floorRatio` tightens with depth.
      params: { floorRatio: { base: 0.45, perDepth: -0.0125, min: 0.40 } } },
    { step: 'lake',
      params: { role: 'Surface', variant: 'lava',
                count:    { base: 0, perDepth: 0.75, max: 3 },     // 0→3 over 4 floors
                // sizeRange tuple decomposed into two scalars per
                // the L4 contract; tuple lerping is a future ext.
                sizeMin:  { base: 10, perDepth: 7.5,  max: 40 },
                sizeMax:  { base: 20, perDepth: 20,   max: 100 } } },
    { step: 'connectors',
      params: { extraLoopChance: { base: 0.10, perDepth: 0.025, max: 0.20 } } },
  ],
  tileFor: { /* … */ },
});
```

What scales:

- **Pipeline params** (numbers, tuples) — direct interpolation.
- **Spawn table densities** (layer 5) — same mechanism.
- **Tile bindings** *can* scale via weighted tiles whose weights are
  scaled, but this is rare; usually the pipeline handles it (more lava
  steps, not lava-er lava).

#### Scaling rules (precise)

- **Numbers**: `lerp(a, b, t)`.
- **Tuples** (e.g. `[10, 20]` → `[40, 100]`): componentwise lerp.
- **Integers**: lerp then `Math.round`. Counts, sizes, depths.
- **Booleans / strings / TileIds**: not scalable. Wrapping them in
  `{ scale: [...] }` is a load-time error.
- **Weighted tile lists**: weights only — the tile id list must match
  on both ends; weights lerp componentwise then re-normalise.
- **`localDepth` for single-floor branches** (`{ range: [3, 3] }`):
  fixed at `0.5` (the midpoint).
- **Out-of-range floors**: clamp `localDepth` to `[0, 1]`. Asking for
  floor 6 in a `[1, 5]` schedule entry is undefined behaviour at the
  schedule level, not a `Scaled` extrapolation.

What doesn't scale:

- The set of pipeline steps themselves (you can't add/remove a step by
  depth). If a feature should only appear past a threshold, gate it
  inside the step (`count: { scale: [0, 3] }` → 0 lakes early).

This keeps themes declarative and avoids per-floor theme variants.

## Layer 5 — Population

Mostly out of scope for this doc, but the interface point matters: the
generator pipeline can leave **hooks** in the role map (`Vault` markers,
"this is a high-density encounter region", "this is a corridor") that the
populator reads. The populator itself is a separate pass that runs *after*
role→tile binding.

This keeps spawn logic out of generators and out of themes' tile maps.
Themes carry spawn *tables*; the populator does the placement.

## Worked example — "Volcanic Caves"

End-to-end, no code changes once layers 1–3 exist. Just data.

### 1. Sprites needed (layer 1)

Already in pack or trivially addable, all `tintable: true`:

- `liquid_wave` (water/lava/acid/chasm — same sprite, different tints)
- `rough_wall` (cave wall variant)
- `cracked_floor` (cave floor variant)
- `ash_drift` (decorative scatter)
- `stairs_down`

### 2. Tiles registered (layer 2)

```ts
defineTile({ id: 'basalt_wall',     sprite: 'rough_wall',     tint: '#3a2418',
  passable: false, blocksSight: true })

defineTile({ id: 'obsidian_floor',  sprite: 'cracked_floor',  tint: '#252028',
  passable: true })

defineTile({ id: 'ash_floor',       sprite: 'cracked_floor',  tint: '#3a342c',
  passable: true })

defineTile({ id: 'lava',            sprite: 'liquid_wave',    tint: '#d04018',
  passable: true,  movementCost: 3,
  onEnter: { effect: 'damage', type: 'fire', amount: 8 },
  onTurn:  { effect: 'damage', type: 'fire', amount: 4 } })

defineTile({ id: 'cracks',          sprite: 'ash_drift',      tint: '#5a2010',
  passable: true })  // decorative, no gameplay
```

### 3. Theme entry (layer 4)

```ts
defineTheme({
  id: 'volcanic_caves',
  displayName: 'Volcanic Caves',

  pipeline: [
    { step: 'cellular_automata',
      params: { floorRatio: 0.45, smoothings: 4, minRegionSize: 80 } },
    { step: 'lake',
      params: { role: 'Surface', variant: 'lava',
                sizeRange: [40, 120], count: [1, 3] } },
    { step: 'connectors',
      params: { ensureConnected: true, extraLoopChance: 0.18 } },
    { step: 'prefab_stamp',
      params: { pool: ['lava_altar', 'vent_chamber'], maxCount: 2,
                placement: 'random_floor' } },
    { step: 'place_stairs',
      params: { role: 'StairsDown', minDistanceFromStart: 30 } },
    { step: 'decorate_scatter',
      params: { tile: 'cracks', density: 0.02, on: 'Floor' } },
  ],

  tileFor: {
    Wall:       'basalt_wall',           // ungated
    Floor: {
      room:     'obsidian_floor',
      corridor: 'obsidian_floor',
      cave: [
        { tile: 'ash_floor',      weight: 70 },
        { tile: 'obsidian_floor', weight: 30 },
      ],
      default:  'obsidian_floor',
    },
    Surface: {
      lava:    'lava',
      chasm:   'chasm',
      default: 'lava',
    },
    Decoration: 'cracks',
    Door:       'iron_door_closed',      // open variant lives in the registry too
    StairsUp:   'stairs_up',
    StairsDown: 'stairs_down',
    Vault:      'obsidian_floor',
  },

  monsters: { /* layer 5 — fire imps, lava elementals, … */ },
  loot:     { /* … */ },
  prefabs:  ['lava_altar', 'vent_chamber'],

  ambient: { globalTint: '#3a1a10', lightLevel: 0.85 },
});
```

### 4. What a "Frozen Caves" biome would cost

```ts
// Three new tiles (one new gameplay behaviour: ice slipperiness)
defineTile({ id: 'ice_wall',    sprite: 'rough_wall',    tint: '#b8d8ff', … })
defineTile({ id: 'ice_floor',   sprite: 'cracked_floor', tint: '#c8e0ff', … })
defineTile({ id: 'shallow_ice', sprite: 'liquid_wave',   tint: '#a8c8e8',
  passable: true, flags: ['slippery'] })

// One theme entry — same pipeline as volcanic, different bindings
defineTheme({
  id: 'frozen_caves',
  pipeline: /* identical or near-identical to volcanic_caves */,
  tileFor: {
    Wall:    'ice_wall',
    Floor:   { cave: 'ice_floor', default: 'ice_floor' },
    Surface: { water: 'shallow_ice', chasm: 'chasm', default: 'shallow_ice' },
    /* … */
  },
  ambient: { globalTint: '#a0c0e0', lightLevel: 1.05 },
});
```

### Mixed-liquid biome (worked snippet)

A hot-springs cave with both water and lava pools:

```ts
pipeline: [
  { step: 'cellular_automata', params: { floorRatio: 0.46 } },
  { step: 'lake', params: { role: 'Surface', variant: 'water',
                            count: { scale: [1, 3] }, sizeRange: [30, 60] } },
  { step: 'lake', params: { role: 'Surface', variant: 'lava',
                            count: { scale: [0, 2] }, sizeRange: [15, 30] } },
  /* … */
],
tileFor: {
  Surface: { water: 'water', lava: 'lava', default: 'water' },
  /* … */
},
```

No new generator code, no new role. Just two configured steps with
different tags.

That's the goal: a new biome should be data, not code.

### Structural worked example — "Stone Dungeon"

Proves the model handles structural layouts (current generator), not
just caves. This is the theme that wraps today's `generateDungeon`
after Build Order step 2.

```ts
defineTheme({
  id: 'stone_dungeon',
  displayName: 'Stone Dungeon',

  pipeline: [
    { step: 'rooms_corridors',           // existing generator, refactored
      params: { roomCount: { scale: [6, 12] },
                roomMinSize: 5, roomMaxSize: 9,
                corridorWidth: 1 } },
    { step: 'place_stairs', params: { role: 'StairsDown' } },
  ],

  tileFor: {
    Wall:       'basalt_wall',           // existing flagstone palette
    Floor:      'flagstone_floor',
    Surface:    'water',                 // unused by this pipeline; default for safety
    Decoration: 'cracks',
    Door:       'oak_door_closed',
    StairsUp:   'stairs_up',
    StairsDown: 'stairs_down',
    Vault:      'flagstone_floor',
  },

  monsters: existingMonsterTable,
  loot:     existingLootTable,
  ambient:  { lightLevel: 1.0 },
});
```

Only two pipeline steps, one of which is the wrapped legacy generator.
The theme system swallows the existing game whole with no behaviour
change — then later additions of `lake`, `cellular_automata`,
`prefab_stamp` extend it.

## Build order

The order matters because each layer unlocks tangible gameplay.

> **Note**: this section reflects the ordering at the time of writing.
> The implementation plan in
> [docs/plans/map-generation-overview.md](../../plans/map-generation-overview.md)
> introduces a Layer 1 (sprite pack autotile + transforms) ahead of
> Layer 2; L1 is renderer-only and has no inter-layer dependencies, so
> it slots first. The numbered order below is otherwise correct.

1. **Layer 1 (added during planning) — Sprite pack autotile +
   transforms.** Renderer-only; no dependency on other layers.
2. **Layer 2 — Tile registry.** Convert `TileType` enum into a
   registry. Doesn't change generation at all; just lets us add water /
   lava / chasm / doors as tiles tomorrow with the existing generator
   emitting them via a hardcoded "default" theme.
3. **Layer 3 — Role-based pipeline.** Refactor the current
   `generateDungeon` into one `GenStep` (`rooms_corridors`) that emits
   roles. Add a trivial "default dungeon" theme (the Stone Dungeon
   example above) that binds those roles to existing tiles. Behaviour
   identical to today; architecture ready. **This is the validation
   moment for the role taxonomy** — if `rooms_corridors` can't
   express what it needs in `(Role, variant)` cleanly, the role list is
   wrong and now is the cheap time to fix it.
4. **Layer 4 — Theme system.** Move the default theme into the registry.
   Add a second theme to prove the abstraction (even if it just retints
   floors).
5. **Then** start adding new generators (CA, rooms-and-mazes, lakes,
   prefabs) — each one slots into existing themes' pipelines.
6. **Layer 5** — populators evolve in parallel from the existing entity
   spawn system.

The heavy lift is 2–4.

## Resolved decisions

- **Trigger model.** Three slots: `onAttemptEnter`, `onEnter`, `onTurn`
  (see "Trigger semantics"). Each accepts a two-tier payload: short
  string id for simple effects (`'fall'`, `'extinguishFire'`), or
  structured payload with explicit discriminator for parameterised
  effects (`{ effect: 'damage', type: 'fire', amount: 8 }`). Effects
  registered in a small effect registry, matching the existing status
  / item-effect pattern.
- **Tile-swap actions** (open door, reveal secret, dig wall) read
  metadata fields on `TileDef` (`opensTo`, `revealTo`, `digTo`) — they
  are *not* triggers. Keeps trigger semantics clean and lets a tile be
  both damaging-on-enter and diggable simultaneously.
- **Decoration is an overlay channel.** `RoleCell.decoration` lives
  alongside the base `role` rather than replacing it. Renderer
  composites in a second pass; gameplay reads only the base role/tile.
- **Theme validation is per-biome** (`Theme.validation:
  ValidationProfile`). Volcanic uses `stairsReachable: 'unlessBlockedBy'`
  with `blockedBy: ['lava']`; mazes use `minLoopCount` /
  `maxDeadEnds`. Falls back to a global default profile.
- **V1 movement scope: walking only.** No swim, fly, phase capabilities
  in V1. All actors walk; water/lava/acid are walkable with effects;
  chasm uses `passable: false` + `onAttemptEnter`. Capability flags
  (`'swimRequired'`, etc.) and per-agent capability checks are
  deferred to V2.
- **Sprite-variant interaction with tints.** Tiles always reference an exact
  sprite (or sprite-set) id; they never go through the `spriteRules`
  variant resolver. Items continue to use variant rules. Today's resolver
  already short-circuits on exact id, so this codifies current
  behaviour and forbids future attempts to add tile-level variant rules.
- **Save format.** Pre-1.0 — break it. `Tile` becomes `{ tileId,
  visible, explored, visualSeed }`. Bump `SAVE_VERSION` when shipped;
  no migration written.
- **Tile mutability.** Gameplay swaps `Tile.tileId` directly (open
  door, dig wall, freeze lava, ignite grass). No separate state slot.
  Cached derived state (pathfinding cost, FOV opacity, autotile masks)
  invalidates on swap.
- **Doors are tile pairs**, not state-ful tiles. `oak_door_closed` /
  `oak_door_open` are two registered tiles; the action swaps. Same
  pattern as digging or freezing.
- **`visualSeed` lifecycle.** When a tile is mutated (dig wall →
  floor), the visual seed is **regenerated** so the new tile picks a
  fresh weighted variant. Preserving the old seed would tie the new
  tile's visual to the destroyed tile's and look odd.
- **Multi-layer tiles.** One tile slot per cell + an optional
  **decoration overlay** rendered as a second pass (no gameplay
  effect). Covers "bones on cave floor", "moss on stone wall". Anything
  with gameplay impact is an entity, not a decoration. A full tile
  stack with priority rules is deferred.
- **Multi-tile features.** Prefabs handle internally (one stamp =
  opaque footprint over many cells). Large interactive objects (a
  2×2 statue you can break, a brazier) are entities sitting on a
  `Floor` cell, not multi-cell tiles.
- **Theme transitions / sub-themes.** Prefabs may carry an optional
  `tileForOverride: Partial<Record<Role, TileBinding>>` that takes
  precedence over the host theme's binding inside the prefab footprint.
  Covers vault embeds without needing a full nested-theme system.
- **Pathfinding cost.** Default cost lives on `TileDef.movementCost`.
  Per-agent overrides (fire elemental seeks lava, ghost ignores walls)
  live in AI components, not on the tile. The tile is agent-agnostic.
  When V2 adds capabilities, pathfinding will run a capability check
  against `flags` first; failed checks make the tile impassable for
  that agent regardless of base `passable`.
- **Autotiling lives in Layer 1 (sprite pack data).** Sprite pack
  entries declare their own `autotile` block (mode + variants) and
  optional `families` registry. Tiles reference a sprite key and
  carry no autotile config. Connection mode is `sameSprite` only;
  packs that need different autotile groups for visually-similar
  tiles ship distinct sprite keys. This keeps swapping sprite packs
  pure data — a pack with plain water and a pack with 47-blob water
  drop in without any tile or code edits.

## Still open

- **Floor-schedule branching.** The depth schedule is a single linear
  progression. Side-branches (Mines, Crypt) and player-chosen branches
  need a richer model — probably a `BranchSchedule` keyed by branch id,
  with one schedule active at a time. Stairs to named branches will
  also extend the role enum (`StairsToBranch`) or carry metadata.
  Defer until branching is on the roadmap.
- **FOV / `ambient.lightLevel` semantics.** Does the field affect FOV
  radius (gameplay) or only the renderer (post-process tint)? Pick one
  before themes start using it.
- **Variant namespacing.** Tags are currently free strings. Risk of typos
  silently falling back to `default`. Probably fine pre-1.0; add a
  `Theme.declaredTags` validation pass if it bites.
- **Sprite-pack failure modes.** Theme binds a tile whose sprite is
  missing from the active pack — hard fail at theme-load, soft
  fall-back, or render nothing? Tile registry validation rules.
- **Region annotations for the populator.** Roles paint cells, but the
  populator wants region-level hints ("this is a corridor, low spawn
  density"). Either add a `RegionTag` layer alongside `RoleMap` or
  derive from role patterns post-hoc. Decide when Layer 5 lands.

## References

- [map-generation.md](map-generation.md) — algorithm research
- [map-generation-pipeline.md](map-generation-pipeline.md) — step
  composition model and algorithm catalog (companion to this doc)
- [material-system.md](../material-system.md) — sibling pattern: same
  sprite + different material = different gameplay item. Tile catalog is
  the same idea applied to terrain.
- [Brogue's "machines"](https://www.rockpapershotgun.com/how-do-roguelikes-generate-levels)
  — example of layer 4 prefab embedding done well.
