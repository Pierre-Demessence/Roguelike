# Layer 5 — Population

Plan for migrating enemy + item placement out of `Game` and onto the
theme's `monsters` / `loot` / `prefabs` fields, completing the
five-layer map-generation architecture.

Depends on: Layer 1 (sprite pack), Layer 2 (tile registry), Layer 3
(role pipeline), Layer 4 (theme system). All four must be merged
before this plan starts — Layer 5 reads `theme.monsters`,
`theme.loot`, and `theme.prefabs`, which Layer 4 introduces as
declared but unwired.

## In Scope

- A `Populator` interface and a registry, parallel to Layer 3
  generators. Each populator is a pure-ish function over
  `(world, themeFields, roleMap, placementContext, rng)`.
- A `runPopulation(theme, ctx)` orchestrator invoked by `runTheme`
  (Layer 4) **after** validation succeeds. Validation failures
  trigger regeneration *before* population runs — populators never
  see a discarded map.
- Spawn-table types: `MonsterTable`, `LootTable`. Layer 4 ships
  `PrefabPool` as a placeholder (`{ entries: ReadonlyArray<unknown> }`);
  this plan replaces that placeholder with the concrete shape
  defined below. No other Layer 4 type is modified.
- Tables are declarative; the populator handles density budgets
  and placement logic.
- Power-budget integration: the existing `spawnEnemiesForFloor`
  bin-packer (`src/mechanics/power/spawn-planner.ts`) is reused
  unchanged. The populator translates a `MonsterTable` into the
  bin-packer's `pool` / `enemyBudget` inputs and calls it once per
  floor.
- A **placement context** that exposes role-aware queries to
  populators: `roleCellsOf(role)`, `variantCellsOf(role, variant)`,
  `randomFloorTile(rng)`, `randomTileMatching(predicate, rng)`,
  `isOccupied(x, y)`, `markOccupied(x, y)`. This replaces the
  current room-centric helpers.
- Two shipped populators: `default_monsters` (port of current
  `populateEnemies`, room-agnostic) and `default_loot` (port of
  current `populateRoom`, density-budgeted, role-filtered).
- A minimal `prefab_stamp` populator stub that consumes
  `theme.prefabs` and stamps from a `PrefabPool` into Vault role
  cells. V1 is a no-op when no `Vault` cells exist.
- Wire both shipped themes from Layer 4 (`stone-dungeon`,
  `volcanic`) with concrete `monsters` and `loot` tables that
  reproduce current floor-progression behaviour.
- Delete `populateEnemies`, `populateRoom`, `randomInRoom`,
  `randomMaterialItem`, and `MAX_ITEMS_PER_ROOM` from
  `src/game/game.ts`. `Game` calls `runTheme` and that's it.

## Out of Scope

- Boss/special-encounter scripting (deferred — `Vault` cells exist
  in Layer 3 but a vault DSL is its own plan).
- Per-region spawn density (e.g. "this room is a barracks"). The
  generator pipeline can already write per-cell tags; consuming
  them as encounter modifiers is a follow-up.
- Themed loot rewriting (e.g. volcanic theme drops fire-resistant
  rings more often). V1 reuses the current `generateItem` material
  pipeline; theme-conditional weight overrides are a follow-up.
- Trap placement, secret-door placement, item-chest stamping —
  these are prefab concerns and land with the prefab DSL plan.
- Dynamic re-population (respawn timers, wandering monsters mid-
  floor). Layer 5 V1 is a one-shot pass at floor entry.

## Requirements (EARS)

- WHEN `runTheme` succeeds validation, THE SYSTEM SHALL invoke
  `runPopulation(theme, { world, spawn, stairs, seed, depth,
  roleMap, width, height })` exactly once before returning, and
  population output SHALL be considered part of the theme's result.

- WHEN a theme declares `monsters: MonsterTable`, THE SYSTEM SHALL
  translate the table into a `spawnEnemiesForFloor` pool, run the
  bin-packer with `subBudgets(Dthis).enemy`, and place each pick
  on a tile satisfying the table's `placement` predicate.

- WHEN a `MonsterTable` entry declares `placement: { role, variant? }`,
  THE SYSTEM SHALL only consider role cells matching that role
  (and variant, if specified) as candidate spawn positions.

- WHEN a `LootTable` declares `density: ScalableNumber`, THE SYSTEM
  SHALL resolve it via the same depth-scaling helper as Layer 4
  and place exactly `floor(density × eligibleCellCount)` items,
  rounded down, with at least zero items.

- WHEN any populator is asked to place an entity on an occupied
  tile, THE SYSTEM SHALL retry up to a populator-defined attempt
  budget (default 8) and silently drop the entity if all attempts
  fail, recording the drop count on the population result for
  diagnostics.

- WHEN `theme.monsters` is empty or `theme.loot` is empty, THE
  SYSTEM SHALL skip the corresponding populator without error.
  Empty tables are valid (boss floors, peaceful biomes).

- WHEN a populator runs, THE SYSTEM SHALL receive a deterministic
  RNG seeded from the floor seed, and two runs with the same
  `(seed, depth, theme)` SHALL produce identical entity placements.

- WHEN `runPopulation` finishes, the placement context's occupied
  set SHALL include the player position, all spawned monsters, and
  all spawned items, so subsequent populators (e.g. `prefab_stamp`
  after `default_monsters`) cannot stack entities.

- IF a populator throws, THEN `runPopulation` SHALL fail the floor
  generation entirely (not silently swallow). Population errors
  surface as build-time bugs, not runtime drift.

## Design

### `MonsterTable`

```ts
interface MonsterEntry {
  /** Race id (required) and optional class id, matching the existing
   *  spawn pool shape consumed by `populateEnemies`. */
  raceId: string;
  classId?: string;
  /** Relative weight inside the theme's pool. */
  weight: number;
  /** Where the monster may spawn. Default: `{ role: 'Floor' }`. */
  placement?: { role: Role; variant?: string };
  /** Optional minimum depth gate. */
  minDepth?: number;
}

interface MonsterTable {
  readonly entries: readonly MonsterEntry[];
  /** Optional override; defaults to `subBudgets(Dthis).enemy`. */
  readonly budgetOverride?: ScalableNumber;
}
```

### `LootTable`

```ts
interface LootEntry {
  /** Either a fixed item template id or a generator key. The
   *  `material` kind drives the existing `generateItem` material
   *  pipeline; `floorD` is bound to `ctx.depth` and `targetP` is
   *  derived per-drop the same way the current `randomMaterialItem`
   *  derives it (`subBudgets(Dthis).loot / max(1, expectedDrops)`),
   *  with `expectedDrops` = the populator's resolved density count. */
  source: { kind: 'template'; id: string } | { kind: 'material' };
  /** Relative weight inside the theme's pool. */
  weight: number;
  /** Where this entry may drop. Default: `{ role: 'Floor' }`. */
  placement?: { role: Role; variant?: string };
}

interface LootTable {
  readonly entries: readonly LootEntry[];
  /** Items per eligible cell, depth-scaled. */
  readonly density: ScalableNumber;
}
```

### `PrefabPool`

Layer 4 ships `PrefabPool` as an opaque placeholder (`{ entries:
ReadonlyArray<unknown> }`) so the `Theme` shape stays stable.
This plan replaces that placeholder with the concrete shape:

```ts
interface PrefabPool {
  readonly entries: readonly { prefabId: string; weight: number }[];
  /** Hard cap per floor, depth-scaled. */
  readonly maxCount: ScalableNumber;
}
```

This is the only type field on `Theme` that this plan re-defines.
`monsters` and `loot` use `MonsterTable` / `LootTable` directly,
replacing Layer 4's matching `SpawnTable` placeholder.

### `PlacementContext`

```ts
interface PlacementContext {
  readonly width: number;
  readonly height: number;
  readonly depth: number;
  readonly seed: number;
  readonly theme: Theme;
  readonly roleMap: ReadonlyArray<ReadonlyArray<RoleCell>>;
  readonly rng: Rng;

  /** Live ECS world; populators spawn entities through `spawnAt`. */
  readonly world: World;
  /** Player spawn position; pre-marked occupied by `runPopulation`. */
  readonly spawn: Vec2;
  /** Stairs-down position (single cell in V1). */
  readonly stairs: Vec2;

  roleCellsOf(role: Role): readonly Vec2[];
  variantCellsOf(role: Role, variant: string): readonly Vec2[];
  randomFloorTile(): Vec2 | null;
  randomTileMatching(pred: (cell: RoleCell, x: number, y: number) => boolean): Vec2 | null;
  isOccupied(x: number, y: number): boolean;
  markOccupied(x: number, y: number): void;

  /** Convenience for entity spawn — wraps `world.spawn` and updates
   *  the occupied set in one call. */
  spawnAt(template: EntityTemplate, x: number, y: number): EntityId;
}
```

The context is built once per floor by `runPopulation` and passed
through every populator in order.

**Construction contract.** `runTheme` (Layer 4) calls
`runPopulation` after validation succeeds, passing:

```ts
function runPopulation(
  theme: Theme,
  args: {
    world: World;
    spawn: Vec2;
    stairs: Vec2;
    seed: number;
    depth: number;
    roleMap: ReadonlyArray<ReadonlyArray<RoleCell>>;
    width: number;
    height: number;
  },
): { reports: Record<string, PopulatorReport> };
```

`runPopulation` constructs the `PlacementContext` internally,
pre-marks `spawn` and `stairs` as occupied, then runs each
populator in order. The L4 caller does **not** see
`PlacementContext` directly — it's an internal Layer 5 type.

### `Populator`

```ts
interface Populator {
  readonly id: string;
  /** Reads only the fields it needs from the theme. The signature
   *  is intentionally `Theme` (not a slice) so populators can co-
   *  read e.g. `theme.monsters` and `theme.ambient` without extra
   *  plumbing. */
  run(theme: Theme, ctx: PlacementContext): PopulatorReport;
}

interface PopulatorReport {
  placed: number;
  dropped: number;
  diagnostics?: Record<string, unknown>;
}
```

### `runPopulation`

See the construction contract above. Hard-coded order in V1:
`default_monsters` → `default_loot` → `prefab_stamp`. A future
revision can let themes declare a `populationPipeline` if needed,
but V1 keeps the order fixed to minimize surface area.

### Populator: `default_monsters`

Port of current `populateEnemies` with three changes:

1. The pool is built from `theme.monsters.entries`, not from a
   global `getAllRaces()` filter.
2. Placement uses `ctx.roleCellsOf(entry.placement.role ?? 'Floor')`
   filtered through `ctx.variantCellsOf` if a variant is given, then
   `ctx.isOccupied`. Rooms are not consulted at all.
3. The first floor cell (player spawn) is reserved up-front by
   `ctx.markOccupied(player.x, player.y)` before population starts.

### Populator: `default_loot`

Port of current `populateRoom` density logic. Density is **per-table
global**, not per-entry — placement filtering happens *after* the
drop count is fixed, never before:

1. Build the eligible-cell pool from the *table-level* placement
   role (`theme.loot.placement.role ?? 'Floor'`). Per-entry
   `placement` overrides are applied as a filter at step 4, not
   used to size the pool.
2. Total drops = `floor(resolvedDensity × eligibleCells.length)`,
   where `resolvedDensity` is `theme.loot.density` evaluated for
   `ctx.depth`.
3. For each drop, weighted-pick an entry from `theme.loot.entries`.
4. Filter the eligible pool by the picked entry's `placement`
   (role + optional variant) using `ctx.variantCellsOf`. If the
   filtered pool is empty after `ctx.isOccupied`, retry the pick
   up to `maxRetries` (default 4) with a *different* entry; on
   exhaustion, drop this slot and continue.
5. Resolve the entry's `source` (named template or `generateItem`
   for a material kind) and place via `ctx.spawnAt`.

This matches the current `populateRoom` semantics (one global
density, per-item filters) and avoids the double-counting trap
where a Lava-only entry would shrink the pool for everyone.

### Populator: `prefab_stamp` (V1 stub)

If `theme.prefabs` is undefined or empty, return zero placements.
Otherwise, find Vault role cells; for each up to `maxCount`,
weighted-pick a prefab id and **log a TODO diagnostic**. Actual
stamping is gated behind the prefab DSL plan; this populator exists
so themes can declare prefab pools without Layer 5 needing a follow-
up rev to consume them.

### Determinism

`ctx.rng` is forked from the floor seed before `runPopulation`
begins. Each populator gets the *same* rng instance, so entity
placement is order-dependent but reproducible. A snapshot test
(`(seed=42, depth=3, theme='stone-dungeon')` → entity ids + tile
positions) locks the contract.

## Phases

### Phase 1 — Types & Registry

- New file `src/map/generation/population/types.ts`: `MonsterTable`,
  `MonsterEntry`, `LootTable`, `LootEntry`, `PrefabPool`,
  `PlacementContext`, `Populator`, `PopulatorReport`.
- New file `src/map/generation/population/registry.ts`: `registerPopulator`,
  `getPopulator`, `clearPopulatorRegistryForTests`.
- Widen Layer 4's `Theme` shape: `monsters?: MonsterTable`,
  `loot?: LootTable`, `prefabs?: PrefabPool`. All optional.
- **Delete the now-dead `SpawnTable` placeholder interface** from
  Layer 4's types module. `MonsterTable` and `LootTable` replace
  it; no other consumer exists. (`PrefabPool` is also re-defined
  here, but the *name* survives, so leave its export wiring alone.)
- Unit tests for registry (idempotency, missing-id throws,
  test-only clear).

### Phase 2 — `PlacementContext`

- New file `src/map/generation/population/placement-context.ts`.
- Implementation backed by a `Set<number>` keyed by `y * width + x`
  for `isOccupied` / `markOccupied`. Pre-bucket role cells once on
  construction so `roleCellsOf` is O(1).
- Tests: occupancy round-trip, role cell bucketing, deterministic
  rng forking, `randomFloorTile` returns null when no eligible
  cells exist.

### Phase 3 — `default_monsters` populator

- New file `src/map/generation/population/default-monsters.ts`.
- Lift current `populateEnemies` body, swap `this.map.rooms` for
  `ctx.roleCellsOf(entry.placement.role ?? 'Floor')`, swap
  `this.world.isOccupied` for `ctx.isOccupied`, and swap the
  `spawnEnemy` / `equipFromBudget` pair for `ctx.spawnAt` followed
  by `equipFromBudget`.
- The pool builder consumes `MonsterTable.entries` directly. Race
  capability flags (`canHaveInventory`, `canHaveEquipment`) still
  apply per-entity because they live on race definitions, not on
  the spawn table.
- Tests: empty table → no placements; variant-keyed placement filters
  correctly; depth gate (`minDepth`) excludes entries; determinism
  snapshot.

### Phase 4 — `default_loot` populator

- New file `src/map/generation/population/default-loot.ts`.
- Density math: `floor(resolveScalable(density, depth) × eligibleCount)`.
- Two source kinds: `template` (lookup by id, spawn directly) and
  `material` (call `generateItem` with the floor's `targetP`).
- **Migration recipe — current 40 / 60 split.** `populateRoom` in
  `game.ts` currently does
  `if (Math.random() < 0.4) randomMaterialItem() else healPotion`.
  In the declarative `LootTable`, this is two entries:
  `[{ kind: 'material', weight: 0.4 }, { kind: 'template', id: 'healPotion', weight: 0.6 }]`
  (or relative weights `[2, 3]`). The `stone-dungeon` theme ships
  with this exact split so `default_loot` output matches the
  current item distribution within statistical tolerance. Snapshot
  test gates the `populateRoom` deletion in Phase 8.
- Tests: zero-density theme → zero items; both source kinds work;
  determinism snapshot.

### Phase 5 — `prefab_stamp` stub & orchestrator

- New file `src/map/generation/population/prefab-stamp.ts` — stub with
  diagnostic logging only.
- New file `src/map/generation/population/run-population.ts` exporting
  `runPopulation(theme, args)` per the construction contract above.
- Tests: order is `default_monsters` → `default_loot` →
  `prefab_stamp`; throwing populator surfaces; reports aggregate
  correctly.

### Phase 6 — Layer 4 `runTheme` integration

- Modify `runTheme` (Layer 4) to call `runPopulation` after
  validation succeeds. Population happens **inside** `runTheme`,
  not in `Game`, so save/load and headless tests get the same
  behaviour.
- `runTheme`'s return type gains a `population` field with the
  populator reports.
- Tests: regenerated maps don't carry stale entities; failed
  validation never invokes population.

### Phase 7 — Theme tables

- Add concrete `monsters` and `loot` tables to `stone-dungeon` and
  `volcanic` themes. Reproduce current spawn behaviour for
  `stone-dungeon` (no behavioural diff vs current main).

  **`minDepth` migration.** The current `populateEnemies` uses the
  global `poolForFloor` helper to gate races (an entire race is
  available iff `D >= race.minDepth`). The new per-entry
  `MonsterEntry.minDepth` is finer-grained but must reproduce
  current behaviour for `stone-dungeon`. Migration recipe:

  - For each race currently in the spawn pool, look up its
    `race.minDepth` (or `0` if undefined).
  - Emit one `MonsterEntry` per `(race, classOption)` with
    `minDepth = race.minDepth`, `weight = race.spawnWeight ?? 1`.
  - Emit a snapshot test: `(seed = 42, depth in {1, 3, 5, 7, 10})`
    against the new populator must produce the same set of entity
    ids as the current `populateEnemies`. The test runs *before*
    the old code is deleted in Phase 8 and serves as the migration
    gate.

  Once the snapshot matches, the `minDepth` table is the source of
  truth and `poolForFloor` becomes unused for monsters (it can
  stay for any other consumer; do not preemptively delete it).

- `volcanic` monster pool: choose the fire-themed entry source as
  a separate, explicit step:
  - Audit the content registry for a fire/lava-affinity race
    (search races for a `fire`-variant-keyed or thematically aligned
    entry).
  - **If found**, use it for the `Surface`/`lava` placement entry
    with `minDepth: 2`.
  - **If not found**, ship `volcanic` with a generic monster pool
    matching `stone-dungeon`'s table for now, and open a tracking
    issue: "VOLCANIC: fire-themed race not implemented; generic
    pool in use." This is acceptable — `volcanic`'s identity comes
    from terrain, not roster, in V1.
- `volcanic.loot` reuses the default material generator with no
  overrides; theme-conditional weights are out of scope.

### Phase 8 — Game integration & cleanup

- Remove `populateEnemies`, `populateRoom`, `randomInRoom`,
  `randomMaterialItem`, `MAX_ITEMS_PER_ROOM` from
  `src/game/game.ts`.
- The map-build call site now reads its result from `runTheme`,
  which already includes population.
- Update or remove tests that reach into `populateEnemies` /
  `populateRoom` directly. The populator unit tests cover the
  underlying behaviour; the `Game` tests should now assert the
  observable end state (count of enemies in world, count of items)
  rather than internal helper calls.

### Phase 9 — Documentation

- New file `docs/technical/population.md`: types, registry
  contract, populator order, determinism guarantees, "how to add a
  new populator", "how to add a new monster/loot entry to an
  existing theme".
- Update `docs/INDEX.md`.
- Update `docs/agent/README.md`: replace any "enemy spawn lives on
  `Game`" text with the new populator path.
- Update Layer 4 plan (mark Layer 5 fields as wired).

## Save Format

No `SAVE_VERSION` bump required. Populated entities are normal
ECS entities and serialize through the existing entity store.
`Theme` is referenced by id at save time (already the case in
Layer 4); population reports are runtime-only and not persisted.

If a future revision moves population reports into the save (for
"map regen reasons" debug overlays), bump `SAVE_VERSION` then.

## Risks & Mitigations

| Risk | Mitigation |
| --- | --- |
| `default_monsters` divergence from current behaviour breaks balance | Snapshot test: same seed + depth + `stone-dungeon` theme produces same monster ids as current `populateEnemies`. Run before deleting the old code. |
| `default_loot` density model drifts from current `MAX_ITEMS_PER_ROOM × 0.4` heuristic | Tune `stone-dungeon.loot.density` so the expected item count matches current rooms × MAX × 0.4 within ±10% across depths 1–10. Capture the calibration in a test. |
| Volcanic monster pool has no fire-themed race | Out-of-band: either land the race first, or ship volcanic with a generic pool and a TODO. Plan calls this out in Phase 7 explicitly. |
| Populator order surprises | Hard-coded order is documented + tested; a follow-up plan introduces declared `populationPipeline` only if a real use case appears. |
| `ctx.spawnAt` + `world.spawn` ordering races with system bootstrapping | Population runs after `runTheme` returns, which itself runs after world is constructed. No system ticks happen during population. |

## Out-of-Plan TODOs (capture, do not do here)

- Vault DSL + actual prefab stamping (`prefab_stamp` becomes real).
- Per-variant spawn density (e.g. lava cells get fewer monsters).
- Theme-conditional loot weights (`volcanic` boosts fire rings).
- Wandering / respawn populators (mid-floor population).

## Implementation Checklist

- [x] Phase 1 — Types & Registry (`population/types.ts`, `population/registry.ts`, updated `theme.ts`)
- [x] Phase 2 — PlacementContext (`population/placement-context.ts`)
- [x] Phase 3 — `default_monsters` populator (`population/default-monsters.ts`)
- [x] Phase 4 — `default_loot` populator (`population/default-loot.ts`)
- [x] Phase 5 — `prefab_stamp` stub & orchestrator (`population/prefab-stamp.ts`, `population/run-population.ts`)
- [x] Phase 6 — `runTheme` integration (world threading, `population` field on result)
- [x] Phase 7 — Theme tables (`stone-dungeon`, `volcanic` monster/loot tables)
- [x] Phase 8 — Game cleanup (deleted `populateEnemies`, `populateRoom`, `randomInRoom`, `randomMaterialItem`, `lootItemsPerRoomMax`, `equipFromBudget`, `randomInt`; cleaned imports)
- [x] Phase 9 — Documentation (`docs/technical/population.md`, updated `docs/INDEX.md` and `docs/agent/README.md`)
- Encounter regions: generator-emitted tags consumed as spawn
  modifiers.
