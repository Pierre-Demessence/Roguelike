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
`getPopulator(id)`. The three shipped populators (`default_monsters`,
`default_loot`, `prefab_stamp`) auto-register on module load via
`population/built-ins.ts`.

## Populator Order

Fixed order in `runPopulation`:
1. `default_monsters` — enemy placement via `spawnEnemiesForFloor`
   bin-packer
2. `default_loot` — item placement via density × eligible cell count
3. `prefab_stamp` — Vault stamping (V1 stub, no-op)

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
  density: { base: 0.04 },
  entries: [
    { source: { kind: 'material' }, weight: 2 },
    { source: { kind: 'template', id: 'healPotion' }, weight: 3 },
  ],
},
```

- `weight` — relative pick likelihood within the table
- `minDepth` — first floor this entry becomes available
- `placement` — restricts to specific role cells (default: `Floor`)
- `density` — items per eligible cell, depth-scaled

## Save Format

No `SAVE_VERSION` bump. Populated entities are normal ECS entities
serialized through the entity store. Population reports are runtime-
only.
