# Population System (Layer 5)

Population is the final layer of the five-layer map-generation
architecture. It places enemies, items, and prefabs onto a validated
floor via declarative tables declared on each theme.

## Architecture

```
runTheme(theme, { ..., world? })
  ├── runPipeline (generators → RoleGrid → tiles)
  ├── validateGrid (quality gates)
  └── runPopulation(theme, { world, roleMap, ... })   ← only when world provided
        ├── createPlacementContext (role bucketing, occupancy set)
        ├── default_monsters.run(theme, ctx)
        ├── default_monster_spice.run(theme, ctx)
        ├── default_loot.run(theme, ctx)
        └── prefab_stamp.run(theme, ctx)
```

## Types

| Type | File | Purpose |
| --- | --- | --- |
| `MonsterTable` / `MonsterEntry` | `population/types.ts` | Declarative enemy spawn table |
| `LootTable` / `LootEntry` | `population/types.ts` | Declarative item drop table |
| `PrefabPool` | `population/types.ts` | Prefab stamp configuration |
| `PlacementContext` | `population/types.ts` | Role-aware cell queries for populators |
| `Populator` / `PopulatorReport` | `population/types.ts` | Populator interface |

## Registry

Populators register via `registerPopulator(p)` and are looked up via
`getPopulator(id)`. Four populators ship by default (`default_monsters`,
`default_monster_spice`, `default_loot`, `prefab_stamp`) and
auto-register on module load via `population/built-ins.ts`.

## Populator Order

Fixed order in `runPopulation`:
1. `default_monsters` — normal-tier monster placement (per-encounter
   parity model: every monster is sized at `D(floor) ± VARIANCE`).
2. `default_monster_spice` — small count of out-of-depth monsters
   sized at `D(floor + SPICE_DEPTH_SHIFT) ± VARIANCE`. Forced 0 on
   floor 1.
3. `default_loot` — item placement via density × eligible cell count;
   each drop sized at `D(floor) · LOOT_FACTOR ± VARIANCE`.
4. `prefab_stamp` — Vault stamping (V1 stub, no-op).

## Per-Encounter Parity Model

Monster and loot sizing share a single tuning module
(`src/mechanics/power/encounter-tuning.ts`):

| Constant | Default | Meaning |
| --- | --- | --- |
| `MONSTER_DENSITY` | `0.012` | Monsters per `Floor` cell |
| `LOOT_DENSITY` | `0.006` | Items per `Floor` cell |
| `LOOT_FACTOR` | `0.85` | Loot target = `D · LOOT_FACTOR` |
| `VARIANCE` | `0.25` | `±25 %` jitter on every targetP |
| `SPICE_COUNT_WEIGHTS` | `[0.10, 0.50, 0.30, 0.10]` | P(0..3) spice |
| `SPICE_DEPTH_SHIFT` | `+3` | Spice sized as if floor were 3 deeper |
| `RACE_FRACTION` | `0.5` | Share of `targetP` allocated to race level (rest to gear) |
| `MAX_MONSTER_LVL` | `100` | Hard ceiling on derived monster level |
| `GROWTH_EPSILON` | `0.01` | Below this growth-per-level, race is treated as zero-growth |

For each monster/loot slot:

1. Resolve count: `floor(density × eligibleCells)`.
2. Pick a template (weighted) from the depth/theme-gated pool.
3. Compute `targetP = D(depth) × (1 ± VARIANCE)` (or shifted for spice;
   scaled by `LOOT_FACTOR` for loot).
4. For monsters: derive level from a race-share of `targetP`:
   - `raceTargetP = RACE_FRACTION × targetP`
   - `level = solveMonsterLevel(race, raceTargetP)` (closed-form;
     see `src/mechanics/power/monster-level.ts`)
   - `equipBudget = max(0, targetP - pBaseRace(race, level))`
   - Zero-growth races (e.g. constructs) stay at level 1 and absorb
     the unspent share through equipment instead.

Everything downstream of `targetP` is derived from P: tweak the
`D(depth)` curve to make deeper floors scale harder, tweak attribute
or HP/MP weights in `weights.ts` to change what a level "buys", and
the level solver follows automatically.

This replaces the prior `subBudgets(D)` enemy/loot/hazard split and
the `spawnEnemiesForFloor` bin-packer.

## Determinism

`ctx.rng` is a mulberry32 PRNG forked from the floor seed before
population begins. Each populator receives the same RNG instance,
so entity placement is order-dependent but reproducible. Same
`(seed, depth, theme)` produces identical entities.

## How to Add a New Populator

1. Implement the `Populator` interface:
   ```ts
   export const myPopulator = {
     id: 'my_populator',
     run(theme: Theme, ctx: PlacementContext): PopulatorReport {
       // ...
     },
   };
   ```
2. Register it:
   ```ts
   import { registerPopulator } from '@/map/generation/population/registry';
   registerPopulator(myPopulator);
   ```
3. Add it to the `populators` array in `runPopulation`.

## How to Add a Monster/Loot Entry to a Theme

Edit the theme file (e.g. `src/content/themes/stone-dungeon.ts`):

```ts
monsters: {
  entries: [
    { raceId: 'orc', weight: 1 },
    { raceId: 'orc', classId: 'warrior', weight: 1, minDepth: 3 },
    { raceId: 'spider', weight: 1, placement: { role: 'Vault' } },
  ],
},
loot: {
  entries: [
    { source: { kind: 'material' }, weight: 2 },
    { source: { kind: 'template', id: 'healPotion' }, weight: 3 },
  ],
},
lootDensity: 0.006,        // theme override; defaults to LOOT_DENSITY
monsterDensity: 0.012,      // theme override; defaults to MONSTER_DENSITY
milestone: 'normal',        // 'normal' | 'boss' | 'shop'
```

- `weight` — relative pick likelihood within the table
- `minDepth` — first floor this entry becomes available
- `placement` — restricts to specific role cells (default: `Floor`)
- `lootDensity` / `monsterDensity` — items/monsters per eligible cell
  (theme-level; falls back to engine defaults)
- `milestone` — reserved for floor-pacing rules; no behavior yet

## Save Format

No `SAVE_VERSION` bump. Populated entities are normal ECS entities
serialized through the entity store. Population reports are runtime-
only.
