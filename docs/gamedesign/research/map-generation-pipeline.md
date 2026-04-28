# Map Generation Pipeline — Composition & Algorithm Catalog

Companion to [map-generation.md](map-generation.md) (algorithm research)
and [map-generation-architecture.md](map-generation-architecture.md)
(layered data model). This doc covers **how generation steps stack
without stomping each other** and **what each generator in the catalog
contributes** to that stack.

If the architecture doc is the *what* (sprite / tile / role / theme),
this doc is the *how* (steps, modes, ordering, contracts).

## TL;DR

A theme's `pipeline` is a list of `GenStep`s run in declared order. Each
step writes into a shared `RoleMap` buffer. Coherence is enforced by
**step contracts** that declare:

- **What roles the step writes** (e.g. `Surface`)
- **What write mode it uses** (paint-fresh / overlay / carve / stamp)
- **What roles it reads as a base** (overlay needs a base; paint-fresh
  doesn't)
- **What roles must already exist on the buffer** (`requires`)

The pipeline runner validates these contracts at theme-load and
enforces them at runtime. Two algorithms stack cleanly because the
second one's contract refuses to write where the first one needs its
output preserved.

```text
Step 1: cellular_automata    paint-fresh: Wall, Floor
Step 2: lake (lava)          overlay on Floor → writes Surface
Step 3: connectors           carve: Wall → Floor
Step 4: prefab_stamp         stamp: footprint over any cells
Step 5: place_stairs         paint-fresh on Floor (one cell)
Step 6: decorate_scatter     overlay on Decoration channel
```

## The four composition modes

Every `GenStep` writes cells in exactly one of these modes. The mode is
declared, not inferred.

| Mode | Behaviour | When to use | Stomping risk |
|---|---|---|---|
| **paint-fresh** | Writes only into `undefined` cells. Existing cells are skipped. | First step in a pipeline; secondary fillers. | None — safe by construction. |
| **overlay** | Writes a different role on top of an existing cell, but only if the existing cell matches `readBase`. | `lake` over `Floor`, `decorate_scatter` over `Floor` or `Wall`. | None if `readBase` is honest. |
| **carve** | Replaces existing cells with a different role, but only if existing role matches `readBase`. | `connectors` (Wall → Floor), `dig_tunnels`. | None if `readBase` is honest. |
| **stamp** | Writes a region wholesale, ignoring what was there. | `prefab_stamp` for vaults, set-pieces, multi-cell features. | High — caller must validate placement. |

### Mode contracts in detail

**paint-fresh** (`writeMode: 'paint-fresh'`, no `readBase`):

- Reads each cell. If unset, writes. If set, skips.
- The first generator in the pipeline almost always uses this on an
  empty buffer.
- Multiple paint-fresh steps can stack: the second only fills cells
  the first didn't touch.

**overlay** (`writeMode: 'overlay'`, `readBase: Role[]`):

- Writes `(role, variant?)` only where the existing cell's role is in
  `readBase`.
- The base role is replaced, not preserved (we collapsed to one role
  per cell — see architecture doc Layer 3). Theme binding handles the
  visual: the new role's tile def carries the gameplay (lava is
  passable, has its own movement cost, etc.).
- Decoration overlays use the `RoleCell.decoration` channel and don't
  replace the base. That's a separate, explicit slot.

**carve** (`writeMode: 'carve'`, `readBase: Role[]`):

- Same as overlay mechanically, but semantically used for "remove a
  barrier" (Wall → Floor) rather than "add a feature" (Floor →
  Surface). Same mode under the hood; distinct names for clarity in
  contracts.

**stamp** (`writeMode: 'stamp'`):

- Writes a region defined by a footprint mask. Does not consult
  existing cells — placement validation is the step's responsibility,
  not the mode's.
- Stamps maintain an internal "occupied footprints" mask across a
  single step invocation, so two stamps in the same step won't collide.
  Across separate stamp steps, the second can overwrite the first
  unless the second's placement logic checks (via reading the buffer).

## Step contract

```ts
interface GenStep<P = unknown> {
  id: string;

  contract: {
    writes: Role[];                          // roles this step may write
    writeMode: 'paint-fresh' | 'overlay' | 'carve' | 'stamp';
    readBase?: Role[];                       // for overlay/carve
    requires?: Role[];                       // must exist on buffer first
    produces?: ('connectivity' | 'stairs' | 'rooms')[];
                                             // semantic guarantees, used by
                                             //   ordering invariants below
  };

  apply(map: RoleMap, rng: RNG, params: P): void;
}
```

The runner validates at theme-load:

- Every `requires` is `produces`d by some earlier step **or** is the
  default unset role (theme-overridable).
- An `overlay` or `carve` step has `readBase` set.
- Cells written by `apply` match the declared `writes` and `writeMode`
  (runtime check in dev builds, stripped in release).

## Ordering invariants

Three rules the pipeline runner enforces. Violating any of them is a
load-time error.

### 1. Connectivity steps run after shape steps

A step that `produces: ['connectivity']` (e.g. `connectors`) must run
after every step that creates the walkable shape it operates on.
Otherwise it's connecting an empty buffer.

### 2. Connectivity-breaking steps run before connectivity steps

A step that can fragment walkable space (e.g. `lake` carving giant
pools) should run **before** connectivity, so connectivity has the
final say. If lake runs after connectors, the connectors' guarantee is
already invalidated and validation will likely regenerate.

Encoded as: `lake` declares `breaks: ['connectivity']`; `connectors`
declares `produces: ['connectivity']`. The runner enforces that
nothing breaking connectivity runs after a step that produced it.

### 3. Stairs and prefab stamps run after the base shape settles

`place_stairs` and `prefab_stamp` typically need to read a stable
walkable region. They go late in the pipeline, after lakes and
connectors but before pure-decoration steps.

The standard order:

```text
1. Shape steps         (paint-fresh: Wall + Floor)
2. Surface/feature     (overlay: Surface, doors)
3. Connectivity        (carve: Wall → Floor where needed)
4. Set-pieces          (stamp: prefabs, vaults)
5. Stairs              (paint-fresh on Floor, one cell)
6. Decoration          (overlay on Decoration channel)
```

A theme's pipeline doesn't have to use every slot, but the order
within whichever slots it uses must be respected.

## The three real failure modes

### A. Connectivity destruction

A `lake` step carves a pool that splits the cave in two. The player
spawns on one side; the stairs are on the other.

**Defenses (any one suffices):**

1. **Validation profile** (architecture doc). Theme declares
   `validation: { stairsReachable: 'unlessBlockedBy', blockedBy: ['lava'] }`.
   The runner checks; failure triggers regenerate.
2. **Order**: lakes before connectors. Connectors run last and bridge
   whatever fragmented regions remain.
3. **Bridge-aware connectors**: a connector variant that knows to dig
   under or around lake cells using a `bridge` prefab.

In practice we'll use 1 + 2 together: lakes-then-connectors as the
default order, validation profile as the safety net.

### B. Region collisions

Two prefab stamps want to place at overlapping locations. Or a stamp
lands on top of stairs. Or two lake steps generate overlapping pools.

**Defenses:**

- Stamps consult the buffer before writing and reject placements where
  the footprint overlaps `noStompRoles: ['StairsDown', 'StairsUp',
  'Door']`.
- Lakes, similarly, consult the buffer and refuse to merge into
  existing surface cells unless explicitly configured to.
- The reject behaviour is per-step config: skip, retry with a
  different position, or fail the pipeline.

Collision avoidance is **the step's responsibility**, not the runner's.
The runner only enforces contract honesty.

### C. Variant conflicts

Step A writes `(Surface, 'water')`. Step B writes `(Surface, 'lava')`
into the same cell. Now we have lava, not water — and probably not
what was intended.

**Defenses:**

- **Last-write semantics declared.** The second write wins. This is
  the contract; not a bug.
- For "I want both" cases, use **two different roles** (e.g. base
  Surface + decoration Splash) or two different sprites stitched into
  one tile def.
- Real layered surfaces (water with ice on top, oil floating on water)
  are deferred — see architecture doc "Still open" / "Multi-layer
  tiles" decision.

## Validation profile hookup

The architecture doc defines `Theme.validation: ValidationProfile`. The
pipeline runner runs it as a final post-step, after all generation and
decoration. If validation fails, the runner regenerates from a fresh
seed (up to a configured retry cap, then escalates).

Profile fields and what they check:

| Field | Check |
|---|---|
| `requireConnected: true` | Flood-fill from any walkable cell reaches all walkable cells. |
| `stairsReachable: 'always'` | Path from `StairsUp` (or spawn) to `StairsDown` exists, treating all `passable: true` tiles as walkable. |
| `stairsReachable: 'unlessBlockedBy', blockedBy: ['lava']` | Same path check, but tiles in `blockedBy` count as impassable for the check. |
| `minLoopCount: N` | Graph analysis: at least N cycles in the walkable region. |
| `maxDeadEnds: N` | At most N cells with degree 1 in the walkable graph. |
| `minWalkableRatio: 0.3` | Walkable cells / total cells ≥ 0.3. |
| `maxWalkableRatio: 0.7` | Walkable cells / total cells ≤ 0.7. |

Profiles compose: every declared field must pass.

## Algorithm catalog

Light coverage — for each generator, the contract and a one-paragraph
summary. Detailed algorithm theory and references live in
[map-generation.md](map-generation.md).

### `rooms_corridors` (legacy wrapper)

```ts
contract: {
  writes: ['Wall', 'Floor', 'Door'],
  writeMode: 'paint-fresh',
  produces: ['rooms', 'connectivity'],
}
```

Wraps the existing `generateDungeon` from `src/map/game-map.ts`.
Generates rectangular rooms and 1-wide corridors connecting them. Used
by the Stone Dungeon theme for backward-compatible behaviour. The
"validation moment" for the role taxonomy — if this can't express its
output cleanly in `(Role, variant)`, the role list is wrong.

Params: `roomCount`, `roomMinSize`, `roomMaxSize`, `corridorWidth`.
Variant emitted: `Floor: 'room' | 'corridor'`, `Wall: 'structural'`.

### `cellular_automata`

```ts
contract: {
  writes: ['Wall', 'Floor'],
  writeMode: 'paint-fresh',
  produces: ['connectivity'],   // when smoothings + minRegionSize tuned
}
```

Standard cave-shape generator. Random fill, then N smoothing passes
where each cell becomes the majority of its neighbours. Optionally
discards regions smaller than `minRegionSize` (this is what gives the
"connectivity" guarantee — but only the largest region; smaller ones
are filled in as wall).

Params: `floorRatio` (initial), `smoothings`, `minRegionSize`,
`birthLimit`, `deathLimit`.
Variant emitted: `Floor: 'cave'`, `Wall: 'natural'`.

### `bsp_partition`

```ts
contract: {
  writes: ['Wall', 'Floor'],
  writeMode: 'paint-fresh',
  produces: ['rooms'],
}
```

Binary space partition: recursively split the map into rectangles,
place a room in each leaf, connect siblings. More structured than
`rooms_corridors` (guaranteed coverage) but visually similar. Useful
for crypts, dungeons with regular geometry.

Params: `minLeafSize`, `maxLeafSize`, `roomPaddingMin`,
`splitRatioRange`.
Variant emitted: `Floor: 'room' | 'corridor'`, `Wall: 'structural'`.

### `drunkard_walk`

```ts
contract: {
  writes: ['Floor'],
  writeMode: 'overlay',
  readBase: ['Wall'],   // walks through walls, carving floor
  produces: ['connectivity'],
}
```

Random walker(s) carve floor cells through walls. Produces organic,
twisty corridors. Often used in combination with rooms (rooms-and-
mazes hybrid) or as primary generator for "tunneled" dungeons.
Connectivity is guaranteed by construction — the walker is one
contiguous path.

Params: `walkers`, `stepsPerWalker`, `branchChance`, `momentum` (0..1).
Variant emitted: `Floor: 'tunnel'`.

### `lake`

```ts
contract: {
  writes: ['Surface'],
  writeMode: 'overlay',
  readBase: ['Floor'],
  breaks: ['connectivity'],   // can fragment walkable space
}
```

Stamps blob-shaped regions of `Surface` tiles onto existing `Floor`
cells. The blob shape is itself usually a cellular-automata variant
(seed point + N grow steps). Configurable count and size. Variant is
provided in params and propagates to every cell.

Params: `role` (must be `'Surface'` for V1), `variant` (`'water'`, `'lava'`,
…), `count`, `sizeRange` (cells per blob).
Variant emitted: whatever `params.variant` declares.

### `connectors`

```ts
contract: {
  writes: ['Floor'],
  writeMode: 'carve',
  readBase: ['Wall'],
  requires: ['Floor'],         // needs walkable regions to connect
  produces: ['connectivity'],
}
```

Finds disconnected walkable regions, carves the shortest paths between
them through walls. Essential after CA + lake. Optional `extraLoopChance`
adds redundant connections to break dead-end-ness.

Params: `ensureConnected`, `extraLoopChance`, `pathStyle` (`'a-star'`
| `'direct'`).
Variant emitted: `Floor: 'corridor'`.

### `prefab_stamp`

```ts
contract: {
  writes: ['Wall', 'Floor', 'Surface', 'Decoration', 'Door',
           'StairsUp', 'StairsDown', 'Vault'],
  writeMode: 'stamp',
  requires: ['Floor'],         // needs floor to find placements
}
```

Stamps a hand-authored prefab (a vault, set-piece, room template) onto
the buffer. The prefab carries its own `RoleCell` grid and an optional
`tileForOverride` map that scopes theme bindings to the footprint.
Placement is validated against `noStompRoles` and a footprint-overlap
mask.

Params: `pool` (prefab ids), `maxCount`, `placement` (`'random_floor'`
| `'corner'` | `'center'`), `noStompRoles`, `failureMode` (`'skip'` |
`'retry'` | `'fail'`).
Variant emitted: whatever the prefab specifies.

### `place_stairs`

```ts
contract: {
  writes: ['StairsUp', 'StairsDown'],
  writeMode: 'paint-fresh',
  readBase: ['Floor'],         // honours floor cells for placement
  requires: ['Floor'],
  produces: ['stairs'],
}
```

Places stair tiles on walkable cells. Often constrained to be far from
spawn (`minDistanceFromStart`) and reachable via existing connectivity.
Single-cell paint-fresh (technically overlay-on-floor with a one-cell
footprint, but `paint-fresh` describes the intent better).

Params: `role` (`'StairsDown'` or `'StairsUp'`), `count`,
`minDistanceFromStart`, `placement` (`'random'` | `'farthest'`).
Variant emitted: none (stairs roles don't have a variant).

### `decorate_scatter`

```ts
contract: {
  writes: ['Decoration'],      // writes the decoration overlay channel
  writeMode: 'overlay',
  readBase: ['Floor', 'Wall'],
}
```

Scatters decoration overlay tiles at low density (`density` parameter,
typically 0.01–0.05). Writes into `RoleCell.decoration`, never replacing
the base role. Visual-only by definition; gameplay never reads the
decoration channel.

Params: `density`, `on` (`'Floor'` | `'Wall'` | `'both'`),
`variant` (forwarded to theme binding).
Variant emitted: whatever `params.variant` declares.

### `corridor_widen` (post-process)

```ts
contract: {
  writes: ['Floor'],
  writeMode: 'carve',
  readBase: ['Wall'],
  requires: ['Floor'],
}
```

Widens 1-wide corridors to 2 or 3 wide. Useful for dungeon themes
that want roomier passages without changing the base generator. Runs
late, after connectors.

Params: `targetWidth`, `chance` (per-corridor probability).
Variant emitted: `Floor: 'corridor'`.

## Worked stacking examples

### Volcanic Caves (deep)

```text
1. cellular_automata    floorRatio 0.45, 4 smoothings → Wall + Floor (cave)
2. lake (lava)           count [0..3], size [40..120] → Surface (lava) overlays Floor
3. connectors            extraLoop 0.18 → Floor (corridor) carves Wall
4. prefab_stamp          pool [lava_altar, vent_chamber], max 2 → stamps over Floor
5. place_stairs          minDist 30 → StairsDown on Floor
6. decorate_scatter      density 0.02, on Floor → Decoration overlay (cracks)
```

Order matters: lakes before connectors, so connectivity has the final
say. The validation profile carries `stairsReachable: 'unlessBlockedBy',
blockedBy: ['lava']` to catch the case where a lava pool walls off the
stairs anyway.

### Stone Dungeon (legacy wrap)

```text
1. rooms_corridors      roomCount [6..12] → Wall + Floor (room/corridor) + Door
2. place_stairs          → StairsDown on Floor
```

Two-step pipeline. The `rooms_corridors` step is the existing
`generateDungeon` wrapped to emit roles. No surfaces, no decorations.
This is the migration target for Build Order step 2 — proves the model
swallows current behaviour without regression.

### Hot Springs Cave (mixed surfaces)

```text
1. cellular_automata    floorRatio 0.46 → Wall + Floor (cave)
2. lake (water)          count [1..3], size [30..60] → Surface (water)
3. lake (lava)           count [0..2], size [15..30] → Surface (lava)
4. connectors            ensureConnected → Floor
5. place_stairs          → StairsDown
6. decorate_scatter      density 0.03 → Decoration (steam, mineral)
```

Two `lake` steps with different tags produce a biome with both water
and lava without any new generator code. The theme binds
`Surface: { water: 'water', lava: 'lava' }`. Step 3 may overwrite some
cells from step 2 (last-write variant conflict — see "Variant conflicts" above);
that's intentional, lava beats water visually.

### Maze (BSP + drunkard hybrid)

```text
1. bsp_partition         minLeaf 6 → Wall + Floor (room/corridor)
2. drunkard_walk         walkers 3, branch 0.15 → Floor (tunnel) carves Wall
3. connectors            extraLoop 0.0 → ensures connectivity
4. corridor_widen        targetWidth 2, chance 0.3 → Floor
5. place_stairs          minDist 50, placement 'farthest'
```

Validation: `minLoopCount: 8, maxDeadEnds: 12` to enforce maze-like
topology. If BSP + drunkard produces too few loops, regenerate.

## Why this composition model

Three properties make it work:

1. **Contracts are honest.** A step that says it writes `Surface` and
   reads `Floor` actually does that. Runtime checks in dev catch
   violations.
2. **Order is declared, not emergent.** The pipeline is a list, not a
   dependency graph the runner solves. Authors decide the order; the
   runner only enforces ordering invariants.
3. **Last-write semantics are explicit.** When two steps touch the
   same cell, the second wins. There's no merge logic to debug.

This shifts coherence work from runtime-magic to author-time data. A
broken pipeline fails at theme-load with a clear error message, not at
playtime with mysterious half-generated maps.

## Build order in this doc's terms

Re-stating the architecture doc's build order in pipeline terms:

1. **Tile registry** (architecture Layer 2) — no pipeline yet.
2. **Single `rooms_corridors` step** + Stone Dungeon theme — exercises
   the pipeline runner with a one-step pipeline. Validates the role
   taxonomy.
3. **Theme registry** — multiple themes, multiple bindings against the
   same one-step pipeline. Validates the binding system.
4. **Add CA, lake, connectors** — first multi-step pipelines.
   Volcanic Caves becomes feasible. Validates composition modes and
   ordering invariants.
5. **Add prefab_stamp, place_stairs, decorate_scatter** — feature-
   complete pipeline. Hot Springs and Maze become feasible.
6. **Add BSP, drunkard_walk, corridor_widen** — fills out the
   algorithm catalog for variety.

Steps 4–6 are where this doc's catalog gets implemented. Steps 1–3
just need the contract scaffolding and one or two generators.

## References

- [map-generation.md](map-generation.md) — algorithm theory, reference games
- [map-generation-architecture.md](map-generation-architecture.md) — sprite/tile/role/theme data model
- [Brogue's level generation](https://www.rockpapershotgun.com/how-do-roguelikes-generate-levels) — the gold standard for layered composition with prefab "machines"
