---
last-updated: 2026-05-01
applicable: ["src/**"]
owner: agent
---

# Agent Operational Doc

## Purpose

Traditional roguelike game prototype — TypeScript + Canvas, zero dependencies.

## Scripts

- `npm run dev` — Vite dev server
- `npm run build` — TypeScript check + Vite build
- `npm run lint` — ESLint check
- `npm run lint:fix` — ESLint with autofix
- `npm test` — Run Vitest tests (`vitest run`)
- `npm run test:watch` — Vitest in watch mode
- `npm run test:coverage` — Tests with V8 coverage report
- `npx tsc --noEmit` — Type-check only

## Git Hooks (Husky)

- **pre-commit**: `npx lint-staged` — runs ESLint --fix on staged `.ts`/`.tsx` files
- **pre-push**: `npm test && npm run build` — full test suite + build verification

## Key Paths

- `src/ecs/component-store.ts` — Project-agnostic ECS primitives (ComponentDef, TagDef, ComponentStore, TagStore)
- `src/ecs/event-bus.ts` — Generic EventBus (priorities, stopPropagation, nested flush, typed handlers)
- `src/ecs/spatial.ts` — SpatialIndex: hash grid for O(1) position lookups
- `src/ecs/query.ts` — QueryBuilder: fluent typed entity queries with tag filters
- `src/ecs/scheduler.ts` — Scheduler: DAG-based system ordering with topological sort
- `src/ecs/template.ts` — EntityTemplate interface: declarative entity blueprints
- `src/game/game.ts` — Game class: loop, state machine, signal-based UI bridge
- `src/game/world.ts` — World class (generic component/tag registry + typed getters + SpatialIndex + spawn())
- `src/game/entity.ts` — Entity factory functions (delegates to world.spawn())
- `src/config/constants.ts` — Game constants (map dims, FOV radius, tile size)
- `src/types/system.ts` — System interface, TurnContext, GameState type
- `src/types/tile-registry.ts` — Data-driven tile registry: `TileDef` shape, `defineTile`/`getTileDef` lookup, derived helpers (`isPassable`, `blocksSight`, `getMovementCost`)
- `src/content/tiles.ts` — Initial 8 tile definitions (wall, floor, stairs, water, lava, chasm, 2 doors)
- `src/types/item-tags.ts` — Canonical item gameplay tags and material compatibility tags (`as const`, no enums)
- `src/systems/player-action.ts` — PlayerActionSystem
- `src/systems/ai.ts` — processAI logic + AISystem
- `src/systems/fov.ts` — Shadowcasting + FOVSystem
- `src/systems/render.ts` — RenderSystem
- `src/rendering/sprite-resolver.ts` — Shared sprite lookup order for tile renderer and UI icon URLs
- `src/components/` — ECS component types (1 file = 1 component + ComponentDef), barrel via `index.ts`
- `src/types/` — Non-component shared types (tile, actions, templates), barrel via `index.ts`
- `src/mechanics/` — Non-system game mechanics (combat, dice)
- `src/test/helpers.ts` — Test utilities: EntityBuilder, createTestMap, createMockRenderer, createTestContext
- `src/content/` — Data-driven content definitions (templates via builders)
- `src/content/enchantments.ts` — Pure data for named equipment enchantments
- `src/mechanics/item-modifiers.ts` — Enhancement/enchantment stat, weight, targeting, and name helpers
- `src/map/game-map.ts` — Dungeon generation (thin wrapper around `runTheme`)
- `src/map/generation/` — Role-based generation pipeline (L3 + L4):
  - `orchestrator.ts` — `runPipeline`: contract validation, step execution, theme application
  - `generator.ts` — `Generator` interface + `GeneratorContract` types
  - `generator-registry.ts` — Generator factory registry (register by id, build from params)
  - `roles.ts` — `Role`, `RoleCell`, `RoleGrid` types
  - `theme.ts` — Full `Theme` shape (pipeline, tileFor bindings, validation, ambient)
  - `theme-registry.ts` — Theme registry (`registerTheme` / `getTheme`)
  - `run-theme.ts` — `runTheme` entrypoint: depth scaling, pipeline build, validation, retry
  - `scalable.ts` — `evaluateScalable`: depth-scaled parameter resolution
  - `validation.ts` — `validateGrid`: connectivity, stairs reachability, density, dead ends
  - `binding.ts` — (inlined in theme.ts) `resolveTile`: simple/weighted/variant-keyed binding
  - `generators/rooms-corridors.ts` — Room-corridor algorithm
  - `generators/place-stairs.ts` — Stairs placement
  - `generators/connectors.ts` — V0 connectivity (still present; L4 has its own validator)
  - `generators/cellular-automata.ts` — Cellular-automata cavern carving (volcanic biome)
  - `generators/lake.ts` — Lake/surface stamping (lava, chasm, water)
  - `generators/trim-to-floor.ts` — Post-step: dilate floor by K (default 1), replace cells outside dilation with `Void` role, crop grid to bbox of `(floor ∪ ring)`. Required for cavern themes so `void`-tile neighbors break wall autotile bleed at the cavern outer edge. Themes opt in via pipeline.
  - `themes/stone-dungeon.ts` — Default theme with full V1 shape
  - `themes/volcanic.ts` — CA-based cavern theme; uses `trim_to_floor`
  - `population/types.ts` — `MonsterTable`, `LootTable`, `PrefabPool`, `PlacementContext`, `Populator`
  - `population/registry.ts` — Populator registry (`registerPopulator` / `getPopulator`)
  - `population/placement-context.ts` — Role-bucketed cell queries, occupancy tracking, deterministic RNG
  - `population/default-monsters.ts` — Per-encounter parity monster placement (count from `monsterDensity × Floor cells`, every monster sized at `D(floor) ± VARIANCE`, level derived from `RACE_FRACTION × targetP` via closed-form `solveMonsterLevel`, gear absorbs the residual)
  - `population/spice-monsters.ts` — Out-of-depth spice pass at `D(floor + SPICE_DEPTH_SHIFT)` (forced 0 on floor 1)
  - `population/monster-spawning.ts` — Shared race-expansion + weighted-pick + equip helpers (used by both monster passes)
  - `population/default-loot.ts` — Item placement via density × eligible cells; each drop sized at `D(floor) · LOOT_FACTOR ± VARIANCE`
  - `population/prefab-stamp.ts` — Vault prefab stamping (V1 stub)
  - `population/run-population.ts` — `runPopulation` orchestrator, invoked inside `runTheme`
- `src/rendering/` — Dual-mode renderer (ASCII + tiles)
  - `src/rendering/autotile-resolver.ts` — Wang4 mask computation + variant selection
  - `src/rendering/sprite-loader.ts` — Autotile config parsing, family/reference validation, variant pre-loading
  - `docs/guides/sprite-pack-authoring.md` — Author-facing guide (mask table, 9-tile mapping, transform refs)

## Invariants

- No enums — use `as const` objects (required by `erasableSyntaxOnly`)
- No `private` constructor parameter properties (same reason)
- Path aliases: `@/` → `src/`. The ECS engine `@pierre/ecs` is a `file:`‑installed sibling repo (`../Entity-Cornponent-System-Engine`), resolved via npm.
- Barrel re-exports in `components/`, `types/`, `systems/`
- Formal system loop: `System` interface with `run(ctx: TurnContext)`
- Turn order: PlayerAction → AI → Regen → FOV → Render (all player-input-gated — no system ticks without a player action; see `docs/technical/systems.md`)
- Engine is a thin scheduler — game logic lives in system files
- ECS: `World extends EcsWorld` owns `Map<EntityId, Component>` stores + `Set<EntityId>` tags
- Game constants in `config/constants.ts`
- Content files contain only pure arrays; spawn logic in `core/entity.ts`
- Enchantments follow the same pure-content pattern: `src/content/enchantments.ts` exports data only, registration happens in `src/content/loader.ts`.
- Material compatibility is tag-based: base types expose `materialTags`,
  materials expose `compatibleBaseTags`, and all callers use
  `isMaterialCompatible()` from `src/types/material.ts`. Use
  `effectiveItemTags(baseType, material)` for class, skill, enchantment, UI,
  or generation filters that care about final item semantics.
- Sprite pack item fallback rules are ordered `spriteRules` entries. They match
  renderable `spriteKey` plus effective item `spriteTags`, and use the lookup
  order hand-authored exact key → first matching rule → generated chromakey key
  → base key → glyph. Generated chromakey keys are tracked separately so
  tintable base sprites do not hide more specific rules.
- Tiles are `{ tileId, visualSeed }`. Per-perceiver visibility/exploration
  lives on the `Vision` ECS component (`src/components/vision.ts`); the FOV
  system iterates `(Position, Vision)` and writes `visible`/`explored`
  byte arrays. V1 only the player has Vision — renderers/AI/tooltip read
  `world.visions.get(playerId)`. Gameplay properties
  (`passable`, `blocksSight`, `movementCost`, tints) are read from the tile
  registry via `getTileDef(tile.tileId)`. Sprite pack `terrainVariants`
  are selected deterministically from the saved tile seed. Tile tints for
  chromakey come from the tile def's `tint` field rather than a separate
  material palette. The old `TileType` enum and `TileMaterialId` palette
  have been removed (Layer 2 migration).
- Actor chromakey tint sources include materials, races, and classes. Classed
  actors use class color/tint id; classless actors use race color/tint id.
- Chromakey-tinted variants (`${baseKey}-${tintId}`) are generated **lazily on
  first lookup** via `ensureTintedSprite` in `src/rendering/sprite-loader.ts`.
  `loadSpritePack` records `chromakeyBases` + `tintColors` instead of
  materializing the full sprite × tint cartesian product. Resolver,
  tile renderer, and sprite-URL helper all go through `ensureTintedSprite`,
  which caches results into `source.sprites` / `source.generatedSpriteKeys`.
- Race `canHaveInventory` / `canHaveEquipment` flags default to true. False
  values override creature builder requests and are used for non-gear races.
- Randomly generated equipment enhancement levels are capped by floor:
  `ceil(floor / 2)`, clamped to `1..9`. Hand-authored items can still
  use any valid `+1..+9`.
- Equipment changes that alter effective max HP/MP preserve missing
  HP/MP, so max-resource enchantments cannot be toggled for permanent
  healing.
- `Equippable.slot` is a preferred/default slot, not the only valid slot for
  hand items. Use `getEquippableSlots()` / `canEquipToSlot()` from
  `@/components` for equip validation and UI affordances. One-handed weapons
  and shields can use either hand; rings can use either ring slot; two-handed
  weapons are canonical to `MainHand` and reserve `OffHand` visually. Use the
  `moveEquipment` action for direct equipped-item moves/swaps between paired
  compatible slots.
- Import components from `@/components` (barrel), not individual files
- **ECS engine lives in a sibling repo** ([Entity-Cornponent-System-Engine](https://github.com/Pierre-Demessence/Entity-Cornponent-System-Engine)) and is consumed via `"@pierre/ecs": "file:../Entity-Cornponent-System-Engine"`. Import via `from '@pierre/ecs'` or subpath `from '@pierre/ecs/modules/<domain>'`. Engine-purity rules (no game-specific imports, no `@/`) are now enforced by the engine repo's own ESLint config, not in Roguelike.
- **Engine docs** are strictly engine-agnostic and live in the engine repo under `docs/`. Game-specific usage belongs in `docs/technical/architecture.md`.
- **Extending the engine**: see the engine repo's [`docs/extending-the-engine.md`](https://github.com/Pierre-Demessence/Entity-Cornponent-System-Engine/blob/main/docs/extending-the-engine.md). Default is **leave in consumer**; promote only with ≥2 real consumers. Core vs `modules/<domain>/` vs consumer is a three-layer triage.

## Dev-only tools

- **Power-budget overlay** (`b` key): toggles the floating `power-budget`
  panel showing `D₀` calibration, per-floor `D`, `P(player)`, and the
  realized-vs-budget enemy/loot/hazard `P` sums. DEV builds only —
  tree-shaken from production via `import.meta.env.DEV`. The panel is
  closed by default; open it during playtesting to spot mispriced
  content (large `Δ` between realized and budget) or starting-balance
  drift (spread > 20 % is highlighted). Computation lives in
  [src/mechanics/power/entity-p.ts](../../src/mechanics/power/entity-p.ts);
  per-turn snapshot is built in
  [src/ui/ui-sync-listener.ts](../../src/ui/ui-sync-listener.ts).
  See [docs/gamedesign/power-budget.md](../gamedesign/power-budget.md).
