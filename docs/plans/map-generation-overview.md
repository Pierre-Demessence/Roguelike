# Map Generation — 5-Layer Migration Overview

Index, dependency graph, merge order, and cross-cutting risks for the
five layer plans that migrate map generation from the current
single-function `generateDungeon` to the role-based pipeline +
theme + populator architecture documented in
[map-generation-architecture.md](../gamedesign/research/map-generation-architecture.md).

## The five plans

| Layer | Plan | One-line summary |
| --- | --- | --- |
| 1 | [layer1-sprite-pack-autotile.md](layer1-sprite-pack-autotile.md) | Autotile (Wang4) + sprite transforms (rotate/flipX/flipY) in the sprite pack |
| 2 | [layer2-tile-registry.md](layer2-tile-registry.md) | Replace `TileType` enum with a runtime tile registry keyed by `TileId` |
| 3 | [layer3-role-pipeline.md](layer3-role-pipeline.md) | `RoleCell` grid + `Generator` interface + orchestrator; ship `stone-dungeon-v0` |
| 4 | [layer4-theme-system.md](layer4-theme-system.md) | Full `Theme` shape (bindings / scaling / validation / regen retry); ship `volcanic` |
| 5 | [layer5-population.md](layer5-population.md) | Wire `theme.monsters` / `theme.loot` / `theme.prefabs` via `Populator` registry |

Each plan is independently reviewed and lint-clean. Each is a
multi-phase implementation roadmap with EARS requirements, types,
risk table, and validation steps.

## Dependency graph

```text
                    ┌──────────────────────┐
                    │ L1: sprite pack      │
                    │   (autotile + xforms)│
                    └──────────┬───────────┘
                               │ renderer-only
                               ▼
                    ┌──────────────────────┐
                    │ L2: tile registry    │
                    └──────────┬───────────┘
                               │ TileDef.passable, TileId
                               ▼
                    ┌──────────────────────┐
                    │ L3: role pipeline    │
                    │   (stone-dungeon-v0) │
                    └──────────┬───────────┘
                               │ RoleCell, Generator,
                               │ runPipeline, applyTheme
                               ▼
                    ┌──────────────────────┐
                    │ L4: theme system     │
                    │   (validation,       │
                    │    runTheme, regen)  │
                    └──────────┬───────────┘
                               │ Theme.monsters/loot/prefabs,
                               │ runTheme + post-validate hook
                               ▼
                    ┌──────────────────────┐
                    │ L5: population       │
                    │   (Populator,        │
                    │    PlacementContext) │
                    └──────────────────────┘
```

- **L1 is independent** of the rest. It only touches the sprite pack
  schema, loader, resolver, and renderer. Can land first or last.
- **L2 → L3 → L4 → L5** is a strict chain. Each layer consumes types
  introduced by the previous one.
- **L1 ↔ L2 has a soft coupling**: L2's renderer integration relies
  on L1's autotile/transform support to render water-corner tiles
  correctly. If L1 is not landed first, water/lava/chasm tiles
  registered in L2 fall back to single-sprite rendering (still
  functional, just visually flat).

## Recommended merge order

1. **L1 first.** No inter-layer dependencies. Unblocks visual work
   for L2/L4 themes. Renderer regression risk contained to one PR.
2. **L2 next.** Foundational. Every later plan reads `TileDef`.
3. **L3.** Restructures generation; gameplay-equivalent to current
   main. Ships `stone-dungeon-v0` with a temporary `connectors`
   step.
4. **L4.** Replaces V0 with the full theme shape, deletes
   `connectors` (per the L3 connectors-lifecycle note in L4
   Phase 5), introduces validation + regen retry, ships `volcanic`.
5. **L5 last.** Wires the population fields L4 declared, deletes
   `populateEnemies` / `populateRoom` from `Game`.

This order means each PR is independently shippable and reversible.
Backing out L5 leaves a working game without volcanic-themed
populations. Backing out L4 leaves L3's stone-dungeon-v0 running.
Backing out L3 leaves the current `generateDungeon` intact.

## Cross-cutting contracts

These are the shared types/contracts that span layer boundaries.
Each is anchored in a specific plan but consumed by later ones.

| Contract | Owner | Consumers |
| --- | --- | --- |
| `TileId`, `TileDef.passable` | L2 | L3 (theme tile output), L4 (validator BFS) |
| `Role`, `RoleCell`, `RoleGrid` | L3 | L4 (binding resolution), L5 (placement context) |
| `Generator`, `GeneratorContext`, `GeneratorContract` | L3 | L4 (extends pipeline with `cellular_automata` / `lake`) |
| Seeded PCG RNG forked from `seed` | L3 | L4 (regen retry derives sub-seeds), L5 (population RNG forked from same seed) |
| `Theme` shape (full) | L4 | L5 (reads `monsters` / `loot` / `prefabs`) |
| `ValidationProfile` + `validateGrid` | L4 | none (internal to runTheme) |
| `runTheme` entrypoint + return type | L4 | `game-map.ts` (replaces `generateDungeon` body) |
| `PlacementContext` | L5 | none (internal to runPopulation) |
| `MonsterTable` / `LootTable` / `PrefabPool` | L5 | L4 placeholder fields are concretised here |

## Cross-cutting risks

These risks span multiple plans. Each plan's individual risk table
covers layer-local risks; this section captures the joint failure
modes.

### 1. Determinism drift across layers

**Risk:** A snapshot test against the current `generateDungeon` +
`populateEnemies` output may pass on L3 alone, then drift on L4
(regen retry uses different sub-seeds) or L5 (entity-id allocation
order changes).

**Mitigation:** Each layer has its own snapshot test against the
*previous* layer's output, not against current main. L3's snapshot
locks role-grid output. L4's snapshot locks tile-grid output for
`stone-dungeon` (which must visually match L3 output). L5's
snapshot locks entity placement for `(seed, depth)`. Drift is
caught at the layer boundary that introduced it.

### 2. Save format compatibility

**Risk:** L2 changes the saved tile shape (`TileType` enum →
`TileId` string). L3/L4/L5 do not require save bumps but L2 does.

**Mitigation:** L2 plan explicitly bumps `SAVE_VERSION` and ships
the migration. L3/L4/L5 do not touch save schemas. Per AGENTS.md,
saves can break freely pre-1.0; the migration is a courtesy, not a
contract.

### 3. Connectors lifecycle (L3 → L4 deletion)

**Risk:** L3 introduces `ConnectorsGenerator` as a temporary V0
stand-in. L4 deletes it. If L3 is merged but L4 is delayed,
`stone-dungeon-v0` keeps the temporary step indefinitely.

**Mitigation:** L3's "Connectors lifecycle" section calls this out;
L4 Phase 5 explicitly owns the deletion. Even if L4 stalls, the
temporary step is a no-op-on-success and only matters in failure
paths (where it's strictly better than nothing).

### 4. minDepth migration (L5 behavioural diff)

**Risk:** L5's per-entry `MonsterEntry.minDepth` replaces the
global `poolForFloor` race gate. If the migration recipe in L5
Phase 7 is not followed precisely, monster spawning subtly diverges
from current main and nobody notices until balance feels off.

**Mitigation:** L5 Phase 7 mandates a snapshot test
(`stone-dungeon` populator output ≡ current `populateEnemies`
output) at depths 1, 3, 5, 7, 10 *before* `populateEnemies` is
deleted. Snapshot test failure blocks the deletion.

### 5. Volcanic theme reliability (L4 regen retry exhaustion)

**Risk:** L4's `volcanic` theme combines cellular automata, a lava
lake, and chasms with a strict `ValidationProfile`. If too many
seeds fail validation, regen retry exhausts and the floor fails to
generate in real play.

**Mitigation:** L4 risk table mandates calibration: ≥90% of seeds
must pass within 1 retry attempt before merge. If calibration
fails, the fallback is to ship `stone-dungeon` only and defer
`volcanic` to a follow-up plan with a tuned generator (e.g.
carve-back `connectors`).

### 6. Renderer integration overlap (L1 ↔ L2)

**Risk:** L1 ships sprite transforms and autotile rules. L2 ships
new tiles (water, lava, chasm) that *use* those features. If L2
lands first, the new tiles render as flat single sprites. If L1
lands first, autotile rules can be authored against L2 tiles that
don't exist yet.

**Mitigation:** L1 first per merge order. L2's tile additions are
visually fine without autotile (just less pretty); L1's transforms
are a no-op for tiles that don't reference them. Neither layer
breaks if the other is delayed.

## Out-of-scope (across all five plans)

These were explicitly deferred by every plan in the set. Capture
them here so they don't get rediscovered as gaps:

- **Boss / vault DSL** — Vault role exists in L3, but a vault
  authoring DSL and stamping populator are a separate plan.
- **Theme variants per depth** — One theme per floor in V1; per-
  region or per-depth theme blends are a follow-up.
- **Wandering / respawn populators** — L5 V1 is a one-shot pass.
- **Theme-conditional loot weights** — L5 reuses the global
  material generator unchanged.
- **Per-tag spawn density** — Spawn placement filters by role+tag,
  but density is per-table-entry, not per-tag.
- **Carve-back `connectors`** — V1 verifies-only; carve-back is
  documented as a future generator.
- **Multi-region maps** — One level per `runTheme` call.
- **Streaming / open-world generation** — Whole-floor generation
  only.

## Implementation status

All five plans are **drafted, peer-reviewed, and lint-clean**. None
are implemented yet. Implementation work begins per the
recommended merge order above.

Plan check-boxes track per-phase progress. As phases are completed,
their `- [ ]` boxes flip to `- [x]`. When a plan is fully complete,
it moves to `docs/plans/done/` per the workflow rules.
