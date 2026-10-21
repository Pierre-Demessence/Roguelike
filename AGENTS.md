# AGENTS.md

Roguelike prototype: TypeScript, Preact (UI), Canvas (map). Pre-1.0, no external consumers. The ECS engine `@pierre/ecs` lives in the sibling repo `../Entity-Cornponent-System-Engine`, installed via `file:` (`package.json`); it is also pre-1.0.

Direction and milestones: [docs/roadmap.md](docs/roadmap.md). Everything not done: [docs/backlog.md](docs/backlog.md).

## Overrides of the generic workflow

The project is pre-1.0 with no shipped clients, so the cost of a clean rename is lowest now. These override the conservative defaults of the global workflow:

- Moving a symbol: delete the old file in the same change; no single-symbol re-export shim. Aggregating barrels that re-export many sibling files (e.g. `src/components/index.ts`) are not relays; keep them.
- Renaming: rename everywhere in one pass; no parallel old and new names, no deprecation period, no `@deprecated`.
- Saves: breaking the save format is fine. `SAVE_VERSION = 0` (`src/persistence/save-load.ts`) is never bumped during development; incompatible saves are discarded. It is bumped at the preprod freeze (M3).
- Work on the current branch. Create a branch or a worktree only when asked.

## How features are built

Each new system lands with the minimum content that makes it judgeable in a real run, then gets a written keep / rework / cut verdict from a playtest (protocol in [docs/roadmap.md](docs/roadmap.md)). Placeholder content and rough balance numbers are fine, as long as there is enough of it to play.

Engine work is pull-only: change the engine when a game milestone needs it, never ahead of the game. The engine's own "20 games" ladder is paused until M1 is done. Never edit or commit in the engine repo from here; engine changes happen in a session opened in that repo.

## Commands

- `npm run dev | build | lint | lint:fix | test | test:watch | test:coverage`. `build` is `tsc && vite build`.
- `src/game/descent.sim.test.ts` runs 10 simulated descents by default, seeds 1 to 10, each named in its test title. `SIM_RUNS` sets the count and `SIM_SEED` replays one seed: `$env:SIM_RUNS=100; npx vitest run src/game/descent.sim.test.ts`, `$env:SIM_SEED=7; npx vitest run src/game/descent.sim.test.ts` (PowerShell).
- Husky: pre-commit runs `lint-staged` (ESLint `--fix` on staged `.ts`, `.tsx`, `.yml`); pre-push runs `npm test && npm run build`.
- The engine checkout must exist at `../Entity-Cornponent-System-Engine`.
- CI and deploy check out the engine at a pinned commit (`ref:` in `.github/workflows/ci.yml` and `deploy.yml`). When porting the game to a new engine commit, bump the `ref:` in both files.

## Layout

One folder per concern under `src/`; no per-file listings (they go stale).

- `components/`: ECS components, one file per component plus its `ComponentDef`; the barrel is `index.ts`.
- `systems/`: systems run by the scheduler (player action, AI, regen, FOV, camera follow, render) and `action-executor.ts`.
- `mechanics/`: rules that are not systems (combat, dice, progression, throwing, pathfinding, item modifiers); `mechanics/power/` is the power-budget math.
- `map/`: `game-map.ts` (tile grid), `generation/` (role-based pipeline, themes applied by `run-theme.ts`), `generation/population/` (monsters, loot, prefabs).
- `content/`: data only (races, classes, items, materials, enchantments, tiles, themes, floor schedule). `loader.ts` registers it.
- `persistence/`: save slots, character registry, storage provider (IndexedDB), settings.
- `rendering/`: ASCII and tile renderers, minimap, sprite pack loading and autotiling.
- `ui/`: Preact screens, panels and components; `store.ts` holds the signals.
- `game/`: `Game` (loop, state), `World`, entity factories, dev tools.
- `config/`, `types/`, `dev/`, `test/helpers.ts` (EntityBuilder, test map and context helpers).

## Invariants

- No enums and no constructor parameter properties (`erasableSyntaxOnly`, `tsconfig.json`); use `as const` objects.
- `@/` maps to `src/` in `tsconfig.json`, `vite.config.ts` and `vitest.config.ts`.
- Tests are collocated as `*.test.ts` next to the code (vitest, `src/**/*.test.ts`). Tests that need a DOM (a real `Game`, panels, keys) start with `// @vitest-environment jsdom`; `src/test/game-harness.ts` builds a `Game` with a faked canvas context. `scripts/docs.test.ts` fails on a broken relative link in `README.md`, `AGENTS.md` or `docs/**/*.md`.
- `World extends EcsWorld` (`src/game/world.ts`). Positions change through `world.move(PositionDef, id, pos)` only, so the spatial index stays in step.
- Turn order is PlayerAction, FOV, AI, Regen, CameraFollow, Render (`TURN_SYSTEMS` in `src/game/turn-pipeline.ts`, which owns the tick). Nothing ticks without a player action. AI and Regen run only when the player's world action returned `'ok'` (`ctx.turnSpent`); a rejected action costs no turn.
- Gameplay randomness draws only from a seeded `RandomFn`: `ctx.rng` per turn, the floor and population rngs in generation (`src/mechanics/seed.ts`, [map-generation.md](docs/technical/map-generation.md#rng-and-reproducibility)). `Math.random` under `src/` outside tests fails lint; `createRunSeed` and the name generator are the only exceptions.
- Content files hold data only; registration happens in `src/content/loader.ts`.
- Material compatibility is tag-based: use `isMaterialCompatible()` (`src/types/material.ts`) and `effectiveItemTags(baseType, material)` for any filter on final item semantics.
- Tiles are `{ tileId, visualSeed }`; gameplay properties come from the tile registry (`getTileDef`). Visibility and exploration live on the `Vision` component, written by the FOV system.
- Equipment slots: `Equippable.slot` is a preferred slot, not the only valid one. Use `getEquippableSlots()` and `canEquipToSlot()` (`src/components/equipment.ts`) for validation and UI; use the `moveEquipment` action to move or swap equipped items between paired slots.
- Equipment changes that alter effective max HP or MP preserve the missing amount (`preserveMissingPools`, `src/systems/action-executor.ts`), so a max-resource enchantment cannot be toggled for free healing.
- Random equipment enhancement is capped at `ceil(floor / 2)`, clamped to `1..9` (`src/mechanics/power/item-gen.ts`); hand-authored items may use `+1..+9`.
- `P` is zero-anchored (attributes priced `stat - 10`, `ATTRIBUTE_BASELINE`) and item `P` comes from `finalItemStats` (`src/mechanics/item-modifiers.ts`): generated candidates and live items must price the same. Random gear stays within `premiumAllowance(floor)` of its plain baseline; floor 1 is plain ([power-budget.md](docs/gamedesign/power-budget.md#43-item-premium-and-enemy-equipment)).
- Races default `canHaveInventory` and `canHaveEquipment` to true; false overrides creature builder requests.
- Sprite lookup order, chromakey tinting and the sprite pack format: [docs/technical/rendering.md](docs/technical/rendering.md).

## Dev-only tools

Behind `import.meta.env.DEV`: the power-budget overlay (key `b`, [docs/gamedesign/power-budget.md](docs/gamedesign/power-budget.md)) and the DevTools panel (teleport, spawn, show all entities, disable FOV; `src/game/devtools.ts`).

## UI rules

Meaning is never carried by color alone. Tooltips use the project components (`src/ui/components/ItemTooltip.tsx`, `MapTooltip.tsx`), not the `title` attribute.

## Docs map

- `docs/roadmap.md`: milestones and their "done when".
- `docs/backlog.md`: everything not done, one line each.
- `docs/decisions.md`: why the code is shaped the way it is, where the code does not say.
- `docs/technical/`: how the code works (architecture, rendering, saves, map generation, auto-path, sprite pack authoring). Reader: whoever changes code.
- `docs/gamedesign/`: what the game is meant to do and why (combat, items, race and class, power budget). Reader: whoever designs or tunes.
- `docs/research/`: open research that is not yet decidable or implementable. Deleted once decided.
- `docs/plans/`: open plans only; deleted when finished.
