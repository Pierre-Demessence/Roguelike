# Map generation

How a dungeon floor is produced: which theme applies to a floor, how a theme's pipeline of generators builds a grid of roles, how the grid is validated and bound to tiles, and how monsters and loot are placed on the result. The per-encounter tuning constants are in [power-budget.md](../gamedesign/power-budget.md). Tile rendering and autotiling are in [rendering.md](rendering.md).

## Flow

```text
buildFloor(floor, worldSeed, carried?)    src/game/floor.ts
  selectThemeForFloor(DEFAULT_FLOOR_SCHEDULE, floor) -> themeId
  generateDungeon(theme, floor, floorSeed, world)   src/map/game-map.ts
    mapSize (scaled at floor) -> requested width x height
    runTheme({ themeId, depth: floor, seed: floorSeed, width, height, world })
      repeat up to 24 attempts, seed = mixSeed(seed, attempt):
        buildGenerator(step, evaluateParams(params, depth)) for each theme step
        runPipeline: steps -> RoleGrid -> applyTheme (role -> tile) -> spawn, stairs
        validateGrid (when the theme has a validation profile)
        runPopulation (when a World is given)       <- only after validation passes
    GameMap built from the returned tiles; rooms extracted from the tiles
```

| Layer | Owns | Source |
| --- | --- | --- |
| Floor schedule | floor number -> theme id | [floor-schedule.ts](../../src/map/generation/floor-schedule.ts), data in [floor-schedule.ts](../../src/content/floor-schedule.ts) |
| Theme | pipeline, role-to-tile binding, validation profile, population tables, map size | [theme.ts](../../src/map/generation/theme.ts), data in [themes](../../src/content/themes/index.ts) |
| Generators | write roles into a shared grid | [generators](../../src/map/generation/generators/index.ts) |
| Orchestrator | runs the steps, checks contracts, resolves tiles | [orchestrator.ts](../../src/map/generation/orchestrator.ts) |
| Validation | accepts or rejects a finished floor | [validation.ts](../../src/map/generation/validation.ts) |
| `runTheme` | retry loop around the above, then population | [run-theme.ts](../../src/map/generation/run-theme.ts) |
| Population | monsters, loot, prefabs | [population](../../src/map/generation/population/run-population.ts) |

Generators never know about tiles, themes or rendering: they write abstract roles. Themes decide what each role looks like and what populates the floor. The same `cellular_automata` step therefore builds a stone cave in one theme and a basalt cave in another, and a new theme is data only.

## Floor schedule

`defineFloorSchedule` takes an ordered list of `{ range: [first, last], themeId }` entries and rejects a schedule that is empty, has non-integer or inverted ranges, does not start at floor 1, or has a gap or overlap between entries.

`selectThemeForFloor(schedule, floor)` returns `{ themeId, localDepth }`:

- `floor` must be an integer >= 1 (otherwise `RangeError`).
- A floor past the last range returns the last theme with `localDepth = 1`.
- Inside an entry, `localDepth = (floor - first) / (last - first)`; a single-floor entry returns 0.

`DEFAULT_FLOOR_SCHEDULE` is floors 1 to 4 `stone-dungeon`, floors 5 to 99 `volcanic`. `buildFloor` reads only `themeId`; nothing consumes `localDepth` yet.

## Roles

A floor under construction is a `RoleGrid`: a 2D array of `RoleCell`s ([roles.ts](../../src/map/generation/roles.ts)). Every cell starts as `{ role: 'Wall' }`.

| Role | Meaning | Written by today |
| --- | --- | --- |
| `Wall` | solid | grid initialisation, `rooms_corridors`, `cellular_automata` |
| `Floor` | walkable ground; spawn and monster/loot placement draw from it | `rooms_corridors`, `cellular_automata` |
| `Surface` | non-floor terrain, distinguished by `variant` (`lava`, `chasm`, `water`) | `lake` |
| `StairsDown` | exit | `place_stairs` |
| `Void` | cells outside the playable area after cropping | `trim_to_floor` |
| `Decoration`, `Door`, `StairsUp`, `Vault` | part of the vocabulary and bound by every theme; no generator writes them | none |

`variant` is the key used by the theme's tile binding (`Surface` + `lava` -> the `lava` tile). `RoleCell.tags` and `RoleCell.decoration` exist on the type; nothing reads them.

## Generator contract

A `Generator` ([generator.ts](../../src/map/generation/generator.ts)) has an `id`, a `contract` and `run(ctx)`. `ctx` carries the shared `grid`, its current `width` and `height`, and `rng`, a seeded `() => number`. A generator draws randomness only from `ctx.rng`. `run` may return `{ error }` to fail the attempt.

| Contract field | Meaning | Checked at runtime |
| --- | --- | --- |
| `requires` | roles that must already exist in the grid before the step | yes: missing role fails the attempt |
| `produces` | roles that must exist in the grid after the step | yes: missing role fails the attempt |
| `writes`, `writeMode`, `readBase` | documents what the step touches and how (`paint-fresh`, `overlay`, `carve`, `stamp`, `crop`) | no: declarative only |

The runner does not verify that a step writes only the roles it declares, and there is no load-time contract or ordering check. Ordering is the theme author's responsibility, using the rules below.

Write modes describe intent:

| Mode | Intent |
| --- | --- |
| `paint-fresh` | builds the base shape over the initial wall grid |
| `overlay` | replaces cells whose role is in `readBase` with another role (a lake over floor, stairs on floor) |
| `carve` | removes a barrier (wall -> floor) |
| `stamp` | writes a footprint wholesale, ignoring what was there |
| `crop` | resizes the grid |

Later writes win: when two steps touch a cell, the second step's role and variant stand.

### Ordering rules

1. Shape generators (`rooms_corridors`, `cellular_automata`) come first; they overwrite whatever the grid held.
2. `lake` runs before `place_stairs`. `place_stairs` finds reachable floor by flood fill over `Floor` cells only, so stairs are always connected to the spawn by floor, never across a lake.
3. `trim_to_floor` runs last among the structural steps. It treats every role except `Wall` and `Void` as intended terrain, so any step that adds terrain must run before it.
4. A step after `trim_to_floor` sees the cropped grid. The orchestrator reads `grid.length` and `grid[0].length` before every step instead of keeping the configured size, and `trim_to_floor` crops the same array object in place.

### `trim_to_floor` and `Void`

`trim_to_floor` marks every cell outside "terrain plus a ring of `ringThickness` cells (8-connected dilation, default 1)" as `Void`, then crops the grid to the bounding box of that area. The ring keeps one layer of `Wall` around the playable area. The `void` tile belongs to no autotile family, so the wall tiles next to it compute their neighbour mask without that side and draw a clean outer face (comment in [tiles.ts](../../src/content/tiles.ts), resolver in [autotile-resolver.ts](../../src/rendering/autotile-resolver.ts)). It fails the attempt when the grid has no terrain. It `requires` `Floor`.

## Generators

Registered in [generators/index.ts](../../src/map/generation/generators/index.ts). A theme step supplies the params; missing params take the defaults below.

| Id | Mode | Requires | Writes | Params (default) | Behaviour |
| --- | --- | --- | --- | --- | --- |
| `rooms_corridors` | paint-fresh | none | `Wall`, `Floor` (produces both) | `maxRooms` (12), `roomMinSize` (4), `roomMaxSize` (10) | Tries up to `maxRooms * 10` random rectangles, skips ones that touch an earlier room, carves the interior, joins each room to the previous one with an L-shaped corridor (axis order random). Carves a centred 8x8 room when none fits. |
| `cellular_automata` | paint-fresh | none | `Wall`, `Floor` (produces both) | `fillProbability` (0.45), `iterations` (4), `floorThreshold` (4), `wallThreshold` (5) | Random fill with a wall border, then smoothing: a wall with >= `wallThreshold` floor neighbours (8-neighbourhood) becomes floor, a floor with < `floorThreshold` becomes wall. Keeps only the largest 4-connected floor component. |
| `lake` | overlay | `Floor` | `Surface` | `sizeRatio` (0.05), `surface` (`'water'`) | Grows one blob of about `floor cells * sizeRatio` from a random floor cell, erodes it so a one-cell floor shore remains, fills concave notches and drops isolated cells (so liquid sprites always see a covered neighbour mask). Writes `Surface` with `variant = surface`. Can leave no blob at all. |
| `place_stairs` | overlay | `Floor` | `StairsDown` (produces it) | none | Takes the first `Floor` cell in row-major order as the start, flood fills over `Floor`, and turns a random reachable cell into `StairsDown`. No minimum distance from the start. |
| `trim_to_floor` | crop | `Floor` | `Void` | `ringThickness` (1) | See above. |

`rooms_corridors` reads `minRooms` from stone-dungeon's params and ignores it. `rooms` collected by the generator instance is not used by population.

## Themes

A `Theme` ([theme.ts](../../src/map/generation/theme.ts)) is registered by id in [theme-registry.ts](../../src/map/generation/theme-registry.ts) (`registerTheme`, `getTheme`; duplicates and unknown ids throw).

| Field | Role |
| --- | --- |
| `pipeline` | ordered `ConfiguredStep`s: `{ step, params }`; params may be scalable |
| `tileFor` | `Record<Role, TileBinding>`, total over all roles (including `Void`) |
| `validation` | optional `ValidationProfile` |
| `mapSize` | requested grid size; each side is a number or a `ScalableNumber`; default 80 x 60 |
| `monsters`, `monsterDensity` | monster table and density override |
| `loot`, `lootDensity` | loot table and density override |
| `prefabs` | prefab pool (population stub) |
| `ambient`, `milestone`, `ConfiguredStep.weight` | declared, not read by any code |

Shipped themes ([themes](../../src/content/themes/index.ts)):

| Theme | Pipeline | Notes |
| --- | --- | --- |
| `stone-dungeon` | `rooms_corridors`, `place_stairs`, `trim_to_floor` | `basalt_wall`; validation: connected, stairs reachable |
| `volcanic` | `cellular_automata` (fill 0.48), `lake` lava 8%, `lake` chasm 4%, `place_stairs`, `trim_to_floor` | `rough_basalt_wall`; lava and chasm tiles; validation below |

Both themes use the same monster list (`orc`, `troll`, `goblin`, `gnome`, `skeleton`) and loot table (a material roll, weight 2, and `healPotion`, weight 3).

### Tile binding

`applyTheme` resolves each cell with `theme.tileFor[role]`; a missing role is an error. A binding is one of:

- a tile id, used for every cell of the role;
- a weighted list of tiles;
- a variant-keyed map with a mandatory `default`, indexed by `cell.variant`.

A variant that is absent from the map falls back to `default`. A weighted list picks from the cell's `visualSeed`, which role cells do not carry, so it resolves to the first entry.

### Depth scaling

`depth` passed to `runTheme` is the absolute floor ([decisions.md](../decisions.md)). A numeric step param or map-size side is either a number or a `ScalableNumber` ([scalable.ts](../../src/map/generation/scalable.ts)):

```text
value = clamp(base + perDepth * depth, min, max)      (perDepth defaults to 0; min and max optional)
```

`evaluateParams` resolves every top-level numeric param, and every top-level object with a `base` key, just before the generators are built. Strings and other values pass through unchanged. Only scalar numbers scale; a step cannot be added or removed by depth.

## Validation

[validation.ts](../../src/map/generation/validation.ts) runs on the bound tiles (not the roles) after `applyTheme`, only when the theme declares a `validation` profile. Omitted fields take the defaults shown. Checks run in this order and the first failure is returned with its code:

| Code | Field (default) | Check |
| --- | --- | --- |
| `bbox_too_small` | `minBboxWidth`, `minBboxHeight` (0) | cropped grid is at least that large |
| `not_connected` | `requireConnected` (true) | every walkable cell is reachable from the spawn |
| `stairs_unreachable` | `stairsReachable` (`'always'`) | the stairs are reachable from the spawn |
| `walkable_ratio_low` / `_high` | `minWalkableRatio` (0), `maxWalkableRatio` (1) | share of `passable` tiles over all cells |
| `dead_ends` | `maxDeadEnds` (unbounded) | walkable cells with at most one walkable 4-neighbour |

Reachability is a 4-neighbour flood fill from the spawn over tiles that are `passable` and not listed in `blockedBy`. `stairsReachable: 'always'` and `'unlessBlockedBy'` run the same flood fill; `blockedBy` applies to both. `minLoopCount` is part of the profile type and is not evaluated. The walkable ratio counts every `passable` tile, including ones in `blockedBy` (lava is passable, chasm is not).

Volcanic: `requireConnected: false` (lakes may isolate floor pockets), `blockedBy` lava and chasm, walkable ratio between 0.20 and 0.95, minimum cropped size 30 x 20.

## `runTheme`

[run-theme.ts](../../src/map/generation/run-theme.ts) is the single entry point from the game into generation.

| Config field | Meaning |
| --- | --- |
| `themeId` | theme to run (unknown id throws) |
| `depth` | absolute floor, used for scalable params and population |
| `width`, `height` | requested grid size (the final size is the cropped grid) |
| `seed` | the floor seed |
| `maxRegenerationAttempts` | default 24 |
| `world` | when present, population runs and spawns entities into it |

Per attempt: `attemptSeed = seed + attempt * 0x9E3779B9` (unsigned 32-bit); generators are rebuilt from the evaluated params; a pipeline error or a validation failure counts as a failed attempt and the next attempt uses a new seed. Unknown generator ids and population errors throw instead of retrying. After the last failed attempt `runTheme` logs a warning with a failure breakdown by code and returns `{ error }`; `generateDungeon` throws it.

On success the result holds `tiles`, `spawn`, `stairs` and the per-populator `population` reports. The spawn is the first `Floor` cell in row-major order of the final grid and the stairs are the first `StairsDown` cell; both are in the cropped grid's coordinates. The pipeline needs both or fails the attempt.

`generateDungeon` builds the `GameMap` from the returned tiles (map size follows the cropped grid) and derives `GameMap.rooms` as the bounding box of each connected passable region of the final tiles, not from the generator's rooms.

### Test room

`generateTestRoom` ([test-room.ts](../../src/map/test-room.ts)) builds a flagstone room with a one-tile wall border and, from 40 x 40 up, a set of wall shapes for autotile checks. It skips the pipeline, validation and population.

## RNG and reproducibility

A run is determined by its `worldSeed` (a u32 drawn once per new game, or `CharacterCreationOptions.seed`, and saved as `engine.worldSeed`) and the player's inputs. [seed.ts](../../src/mechanics/seed.ts) derives every stream from it with `deriveSeed`, which folds integer parts into the seed and runs a murmur3 finalizer after each one, so neighbouring inputs (floor 3 and floor 4) give unrelated seeds.

```text
worldSeed
|- floorSeed(level)         = deriveSeed(worldSeed, SEED_DOMAIN.floor, level)
|  |- attemptSeed(a)        = mixSeed(floorSeed, a)                              run-theme.ts
|  |  |- generation rng     = makeSeededRng(attemptSeed)                         generators, via ctx.rng
|  |  `- population rng     = makeSeededRng(deriveSeed(attemptSeed, SEED_DOMAIN.population))
|  `- tile visualSeed(x, y) = deriveSeed(floorSeed, SEED_DOMAIN.visual, x, y)
`- turnRng(turnNumber)      = makeSeededRng(deriveSeed(worldSeed, SEED_DOMAIN.turn, turnNumber))
```

- Building floor N twice from one `worldSeed` gives the same tiles, `visualSeed`s, spawn, stairs and entities (templates, positions, gear, loot, materials, enchantments). Entity ids can differ when a player is carried in, because the carried ids are claimed first; the content does not.
- The population rng is a sub-seed of the attempt seed, so its stream does not replay the generators' draws.
- Population draws everything from `ctx.rng`: the placement context's own stream, `equipEnemy` for monster gear and `generateItem` for loot. `equipEnemy`, `generateItem`, `generateItemBase` and `pickWeighted` take a required `rng`.
- Tiles created without a generated seed (the `GameMap` constructor fill, `setTile` on a changed tile, the test room) take `coordinateVisualSeed(x, y, tileId)`.
- The engine's `@pierre/ecs/modules/rng` supplies `makeSeededRng` (mulberry32), `shuffle` and `pick`. Generators shuffle with `shuffle`, not `sort(() => rng() - 0.5)`. The engine's `shuffle`, `pick` and `randomInt` default their `rand` argument to `Math.random`, which lint cannot see: always pass the rng.
- Turn rolls (combat, throws) are covered in [architecture.md](architecture.md#turn-loop); `worldSeed` and `turnNumber` are the whole RNG state of a run.
- `Math.random` is a lint error under `src/` outside tests. The exceptions are `createRunSeed` and the character name generator, each with an inline disable that gives its reason.

## Population

`runPopulation` ([run-population.ts](../../src/map/generation/population/run-population.ts)) runs only when `runTheme` has a `World`, after validation. It builds a `PlacementContext`, marks the spawn and stairs cells occupied, then runs the populators in a fixed order, storing each `PopulatorReport` (`placed`, `dropped`, optional `diagnostics`) under the populator's id. A populator that throws aborts generation with `Populator "<id>" failed: ...`.

| Order | Id | Responsibility |
| --- | --- | --- |
| 1 | `default_monsters` | normal monsters at the floor's target power |
| 2 | `default_monster_spice` | a few out-of-depth monsters |
| 3 | `default_loot` | floor items |
| 4 | `prefab_stamp` | vault prefabs (stub) |

The list is hardcoded in `runPopulation`. There is no populator registry.

### Placement context

[placement-context.ts](../../src/map/generation/population/placement-context.ts) buckets role cells once and offers `roleCellsOf`, `variantCellsOf`, `randomFloorTile`, `randomTileMatching`, an occupancy set (`isOccupied`, `markOccupied`), `spawnAt(template, x, y)` (spawns into the world and marks the cell occupied) and the shared `rng`. Population picks cells from every `Floor` cell, including floor not connected to the spawn on themes that do not require connectivity. A placement spec `{ role, variant? }` falls back to all cells of the role when the variant has none on this floor.

### Monsters (`default_monsters`)

Source: [default-monsters.ts](../../src/map/generation/population/default-monsters.ts), [monster-spawning.ts](../../src/map/generation/population/monster-spawning.ts).

1. `count = floor(density * Floor cells)`, with `density = theme.monsterDensity ?? MONSTER_DENSITY`. No monsters table or no floor means no placement.
2. Race expansion (`buildSpawnPool`): each `MonsterEntry` (`raceId`, optional `placement`, `minD`, `maxD`, `themes`, `spawnWeightMul`) becomes one classless template when the race does not require a class, plus one template per class the race accepts ([race-class.md](../gamedesign/race-class.md)). Range gating and `spawnWeight` come from the race, with the entry's fields overriding or multiplying them. Every template carries the base race power; class power is not modelled.
3. Gating (`poolForFloor`): a template is eligible when the floor is within `minD` to `maxD`, the theme id is in `themes` (when set) and its weight is positive. An empty pool drops the whole count and reports the reason.
4. Per slot: weighted-pick a template, then `sizeMonster`: the monster level is solved from the unjittered `D(depth)` (`RACE_FRACTION * D`, `solveMonsterLevel`) and `equipBudget = jitter(max(0, D - race power at that level))`, so the variance lands on the gear only.
5. Place: up to 8 random candidate cells, skipping occupied ones; the creature is built with the `basic` AI, 10 gold, an inventory, equipment and the attributes a player of its race has at that level (`attributesAtLevel`), then `equipEnemy` picks gear within `equipBudget` and the gear is put straight into equipment slots (the items have no map position). A slot that finds no free cell counts as dropped.

Constants (`MONSTER_DENSITY`, `RACE_FRACTION`, `VARIANCE` and the rest) live in [encounter-tuning.ts](../../src/mechanics/power/encounter-tuning.ts) and are tabulated in [power-budget.md](../gamedesign/power-budget.md). Monsters land uniformly at random, not in groups ([encounter-locality.md](../research/encounter-locality.md)).

### Spice monsters (`default_monster_spice`)

Source: [spice-monsters.ts](../../src/map/generation/population/spice-monsters.ts). Floor 1 gets none. Otherwise the count is rolled from `SPICE_COUNT_WEIGHTS`, and the pool is gated and the target power computed at `depth + SPICE_DEPTH_SHIFT`. Template choice, level solving, equipping and placement are the same functions as the normal pass. Gear is picked at the shifted depth too (`gearFloor` of `spawnOneMonster`), so a spice monster's premium allowance is that of the deeper floor. There is no visual marker for spice monsters.

### Loot (`default_loot`)

Source: [default-loot.ts](../../src/map/generation/population/default-loot.ts).

1. `count = floor(density * Floor cells)`, with `density = theme.lootDensity ?? LOOT_DENSITY`.
2. Per drop: weighted-pick a `LootEntry`; if its placement has no cells, re-pick up to 4 times. Find an unoccupied candidate in up to 8 tries, otherwise drop.
3. `premiumTarget = LOOT_FACTOR * premiumAllowance(depth)` with jitter. A `template` entry spawns the fixed item from the registry regardless of it; a `material` entry calls `generateItem({ floorD, premiumTarget })` and builds the item with its base type, material, enchantments and enhancement. A `null` pick counts as dropped.

### Prefab stamp (`prefab_stamp`)

Source: [prefab-stamp.ts](../../src/map/generation/population/prefab-stamp.ts). A stub: with a `prefabs` pool and `Vault` cells it reports diagnostics (and warns in dev builds) and places nothing. No theme declares a pool and no generator writes `Vault`.

## Adding things

### A theme

1. Create `src/content/themes/<id>.ts` exporting a `Theme`: a pipeline from the registered generators, a `tileFor` for every `Role` (including `Void`), and the monster and loot tables. Every tile id must be defined in [tiles.ts](../../src/content/tiles.ts).
2. Import and `registerTheme` it in [themes/index.ts](../../src/content/themes/index.ts) (loaded by `game-map.ts`).
3. Add it to `DEFAULT_FLOOR_SCHEDULE` in [content/floor-schedule.ts](../../src/content/floor-schedule.ts); ranges stay contiguous from floor 1.
4. Include `place_stairs` (the orchestrator fails an attempt that has no `StairsDown` cell) and, for a compact map, end with `trim_to_floor`. Add a `validation` profile when lakes or caves can break connectivity.
5. List `raceId`s in `monsters`. A race with a `themes` list only spawns in the themes it names, so add the new id there or to the entry's `themes`.
6. Add a collocated test (see `volcanic.test.ts`).

### A generator

1. Write a class implementing `Generator` under `src/map/generation/generators/` with an honest `contract`; read dimensions from `ctx`, draw randomness only from `ctx.rng`, and return `{ error }` instead of throwing for an unsatisfiable grid.
2. `registerGenerator(id, factory)` in [generators/index.ts](../../src/map/generation/generators/index.ts). The factory receives the evaluated params and supplies defaults.
3. Use the id as `step` in a theme pipeline. A new role needs an entry in `Role` and in every theme's `tileFor`.
4. Add a collocated `*.test.ts`.

### A populator

1. Implement `Populator` (`id`, `run(theme, ctx) -> PopulatorReport`) under `src/map/generation/population/`; place entities with `ctx.spawnAt`, check `ctx.isOccupied`, use `ctx.rng`.
2. Add it to the `populators` array in `runPopulation`; order in that array is run order.
3. A table the theme must supply is a new optional field on `Theme`, with its types in [population/types.ts](../../src/map/generation/population/types.ts).

## Not built

Vault and boss prefab DSL, theme blends, wandering and respawn populators, other level algorithms (BSP, drunkard's walk, WFC), multi-region maps and the other open items are in [backlog.md](../backlog.md).
