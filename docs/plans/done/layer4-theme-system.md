# Plan: Layer 4 — Theme System

Upgrade the V0 theme stub shipped in Layer 3 (`stone-dungeon-v0`,
unconditional 1:1 role → tile mapping) into the full theme system
described in
[map-generation-architecture.md](../gamedesign/research/map-generation-architecture.md)
Layer 4.

After this plan the engine supports: weighted tile bindings, variant-gated
bindings (`Surface: water/lava/acid/chasm`), depth-scaled generator
params, validation profiles (reachability + density + shape
constraints), an ambient-style block, and a theme registry that lets
the dungeon spawner pick a theme by id. Population hooks
(`monsters` / `loot` / `prefabs`) are part of the `Theme` shape
because Layer 4 owns the schema, but the **population executor** is
Layer 5 work and stays out of scope.

This plan **depends on Layer 3** (orchestrator, `RoleCell`,
`Generator` interface, base `Theme` and `applyTheme` must exist).
It does **not** depend on Layer 1.

Pre-1.0 reminder per `AGENTS.md`: aggressive cleanup is fine.
The Layer 3 V0 theme will be replaced wholesale by the new shape;
its `stone-dungeon-v0` id is preserved (now configured with the new
schema) so the rest of the codebase doesn't churn.

## Summary

Replace the minimal Layer 3 `Theme` interface with the full shape:
`{ id, displayName, pipeline, tileFor, validation?, monsters, loot,
prefabs?, ambient? }`. Implement the binding resolution algorithm
(simple / weighted / variant-keyed forms), depth-scaled params for
configured steps, validation profile checks (the `connectors` step
becomes a thin wrapper around the validation runner), and a small
theme registry. Ship two themes to prove the abstraction:
`stone-dungeon` (re-skin of V0) and `volcanic` (rooms with a lake of
lava and chasms; uses Surface variant binding).

## Requirements (EARS)

- WHEN the orchestrator runs a `Theme`'s pipeline, THE SYSTEM SHALL
  expand each `ConfiguredStep` into a concrete `Generator` instance
  using the registered generator id and the configured params.
- WHEN a `ConfiguredStep`'s params include `ScalableParams` fields,
  THE SYSTEM SHALL evaluate them against the current depth before
  passing them to the generator.
- WHEN `applyTheme` resolves a `RoleCell` to a tile id, THE SYSTEM
  SHALL select using the binding form: `TileId` returned directly,
  `WeightedTiles` weighted-picked by the cell's `visualSeed`, variant-keyed
  maps gated by `RoleCell.variant`.
- WHEN a `RoleCell` has a `decoration` overlay, THE SYSTEM SHALL
  resolve it as a second tile id against the `Decoration` binding
  using `decoration.variant`, leaving the base-tile resolution
  unchanged.
- WHEN a variant-keyed binding lookup misses (no entry for the given variant),
  THE SYSTEM SHALL fall back to the binding's `default` entry.
- WHEN a variant-keyed binding has neither a matching variant nor a `default`,
  THE SYSTEM SHALL fail at generation time with a clear error
  identifying the role, variant, and theme.
- WHEN a generated map fails the theme's `ValidationProfile` checks
  (connectivity / stairs reachability / density bounds / shape
  constraints), THE SYSTEM SHALL signal "regenerate" up to a fixed
  retry budget; if the budget is exhausted, return an error.
- WHEN the validation runner needs to know whether a tile is
  walkable, THE SYSTEM SHALL look up `TileDef.passable` from the
  Layer 2 tile registry. The validator receives the registry as an
  explicit parameter so it stays unit-testable without bootstrap.
- WHEN a theme declares `validation` as a partial object, THE
  SYSTEM SHALL merge each unspecified field with its default in
  isolation (per-field merge, not whole-object replacement). The
  field defaults are: `requireConnected: true`,
  `stairsReachable: 'always'`, `blockedBy: []`, `minLoopCount: 0`,
  `maxDeadEnds: Infinity`, `minWalkableRatio: 0`,
  `maxWalkableRatio: 1`.
- WHEN a theme declares `validation: undefined`, THE SYSTEM SHALL
  apply a default profile (`requireConnected: true`,
  `stairsReachable: 'always'`).
- WHILE a theme declares an `ambient` block, THE SYSTEM SHALL
  expose those values to the renderer at draw time so they can be
  applied as a global tint / fog / light level.
- WHEN a theme is requested by id from the registry, THE SYSTEM
  SHALL return the registered theme; an unknown id throws.
- WHILE this plan is in scope, the existing `stone-dungeon-v0`
  behaviour SHALL be preserved end-to-end (a save authored before
  this plan and reloaded after, against the registry-fronted
  `stone-dungeon` theme, produces visually identical dungeons for
  the same seed).

## Scope

In scope:

- New `Theme` shape per the architecture doc (full version).
- New `TileBinding` resolution: simple, weighted, variant-keyed.
- New `ScalableParams` and depth evaluation
  (`number | { base: number, perDepth: number, max?: number }`).
- New `ValidationProfile` runner — reusable across themes.
- Replace the Layer 3 `connectors` generator with a final
  `validate` step driven by the active theme's profile.
- Theme registry (`registerTheme(theme)`, `getTheme(id)`).
- Two shipped themes:
  - `stone-dungeon` — preserves Layer 3 V0 behaviour with the new
    shape (single weighted binding, default validation).
  - `volcanic` — uses variant-keyed Surface binding (lava + chasm), variant-keyed
    Wall binding (structural vs natural), depth-scaled lake size,
    custom validation (`blockedBy: ['lava']`).
- Wiring: the orchestrator entrypoint takes a `themeId` (and depth)
  and resolves the theme + builds the pipeline + runs validation +
  applies binding all in one place.
- Tests: binding resolution (each of 3 forms + variant-keyed-default
  fallback + variant-keyed-error), depth scaling math, validation profile
  pass/fail per check, two-theme round-trip, regeneration retry on
  validation failure.

Out of scope (deferred):

- Population (Layer 5): the `monsters`, `loot`, `prefabs` fields
  exist on `Theme` so themes can declare them, but the spawn
  executor is Layer 5. Themes in this plan declare empty / TODO
  spawn tables.
- Ambient renderer hookup: theme exposes `ambient`; the renderer
  reading and applying it is a follow-up render task. The `Theme`
  shape carries the data; consumers connect later.
- Theme variants / sub-themes (e.g. `stone-dungeon.cathedral`).
  V1 keeps theme ids flat.
- Prefab stamping (`prefabs?: PrefabId[]`). Field exists; loader
  and stamp generator are deferred.
- New tile registry entries beyond what Layer 2 already ships.
  `volcanic` reuses `lava`, `chasm`, `flagstone_floor`,
  `basalt_wall` from Layer 2; if visually-distinct walls are
  desired (`cut_stone_wall`, `rough_basalt_wall`), they are
  registered as part of this plan but use Layer 2's existing
  sprites with different tints.
- `lake` and `cellular_automata` generators required by `volcanic`
  in their full form. V1 ships **minimal** versions of these
  generators (enough to make `volcanic` produce a valid map),
  flagged in the catalog as "v0 stub" so a future plan can
  upgrade them without changing the theme contract.

## Type changes

```ts
// src/map/generation/theme.ts (rewritten)

export interface ScalableNumber {
  base: number;
  perDepth?: number;        // value at depth d = base + perDepth * d
  max?: number;             // clamp ceiling
  min?: number;             // clamp floor
}

export type Scalable<T> = T extends number ? number | ScalableNumber : T;

export type ScalableParams<P> = {
  [K in keyof P]: Scalable<P[K]>;
};

export interface ConfiguredStep<P = unknown> {
  step: GenStepId;          // registered generator id
  params: ScalableParams<P>;
  weight?: number;          // reserved for future variant-pick
}

export type WeightedTiles = ReadonlyArray<{ tile: TileId; weight: number }>;

export type TileBinding =
  | TileId
  | WeightedTiles
  | {
      default: TileId | WeightedTiles;
      [variant: string]: TileId | WeightedTiles;
    };

export interface ValidationProfile {
  requireConnected?: boolean;
  stairsReachable?: 'always' | 'unlessBlockedBy';
  blockedBy?: TileId[];
  minLoopCount?: number;
  maxDeadEnds?: number;
  minWalkableRatio?: number;
  maxWalkableRatio?: number;
}

export interface AmbientStyle {
  globalTint?: string;      // hex
  fogTint?: string;
  lightLevel?: number;      // 0..1
}

export interface SpawnTable {
  // Layer 5 will define this. V1 placeholder.
  entries: ReadonlyArray<unknown>;
}

export interface PrefabPool {
  // Layer 5 will define the entry shape. V1 placeholder so Layer
  // 5 can populate fields without breaking Theme contract.
  entries: ReadonlyArray<unknown>;
}

export interface Theme {
  readonly id: string;
  readonly displayName: string;
  readonly pipeline: ReadonlyArray<ConfiguredStep>;
  readonly tileFor: Readonly<Record<Role, TileBinding>>;
  readonly validation?: ValidationProfile;
  readonly monsters: SpawnTable;
  readonly loot: SpawnTable;
  readonly prefabs?: PrefabPool;
  readonly ambient?: AmbientStyle;
}
```

```ts
// New entrypoint (replaces direct runPipeline)
export interface RunThemeConfig {
  width: number;
  height: number;
  seed: number;
  depth: number;
  themeId: string;
  /** Live ECS world. Passed through to Layer 5's `runPopulation`
   *  after validation succeeds. See Phase 6 "L4↔L5 interface". */
  world: World;
  maxRegenerationAttempts?: number;   // default 8
}

export interface RunThemeResult {
  tiles: TileId[][];
  spawn: { x: number; y: number };
  stairs: { x: number; y: number };
  /** Populator reports keyed by populator id. Empty record until
   *  Layer 5 lands. */
  population: Record<string, PopulatorReport>;
}

export function runTheme(
  config: RunThemeConfig
): RunThemeResult | { error: string };
```

```ts
// Generator registry — needed because pipeline references generators
// by string id (decouples theme JSON-likeness from generator imports)
export function registerGenerator(
  id: string,
  factory: (params: Record<string, unknown>) => Generator
): void;

export function buildGenerator(
  id: string,
  params: Record<string, unknown>
): Generator;
```

## Theme: `stone-dungeon` (V1)

```ts
{
  id: 'stone-dungeon',
  displayName: 'Stone Dungeon',
  pipeline: [
    { step: 'rooms_corridors', params: {
        minRooms: { base: 6, perDepth: 0.5, max: 14 },
        maxRooms: { base: 12, perDepth: 1, max: 22 },
      } },
    { step: 'place_stairs', params: {} },
  ],
  tileFor: {
    Wall:       'basalt_wall',
    Floor:      'flagstone_floor',
    StairsDown: 'stairs_down',
    Surface:    { default: 'flagstone_floor' },   // unused by this theme
    Decoration: { default: 'flagstone_floor' },   // unused
    Door:       { default: 'oak_door_closed' },   // unused
    StairsUp:   { default: 'flagstone_floor' },   // unused
    Vault:      { default: 'flagstone_floor' },   // unused
  },
  validation: { requireConnected: true, stairsReachable: 'always' },
  monsters: { entries: [] },
  loot: { entries: [] },
}
```

## Theme: `volcanic` (V1)

```ts
{
  id: 'volcanic',
  displayName: 'Volcanic Caves',
  pipeline: [
    { step: 'cellular_automata', params: {
        fillProbability: 0.45,
        iterations: 4,
      } },
    { step: 'lake', params: {
        surface: 'lava',
        sizeRatio: { base: 0.10, perDepth: 0.01, max: 0.25 },
      } },
    { step: 'lake', params: {
        surface: 'chasm',
        sizeRatio: { base: 0.05, perDepth: 0.005, max: 0.12 },
      } },
    { step: 'place_stairs', params: {} },
  ],
  tileFor: {
    Wall:       'rough_basalt_wall',
    Floor:      'flagstone_floor',
    StairsDown: 'stairs_down',
    Surface: {
      lava:    'lava',
      chasm:   'chasm',
      default: 'lava',
    },
    Decoration: { default: 'flagstone_floor' },
    Door:       { default: 'oak_door_closed' },
    StairsUp:   { default: 'flagstone_floor' },
    Vault:      { default: 'flagstone_floor' },
  },
  validation: {
    requireConnected: true,
    stairsReachable: 'unlessBlockedBy',
    blockedBy: ['lava', 'chasm'],
    minWalkableRatio: 0.30,
    maxWalkableRatio: 0.65,
  },
  ambient: { fogTint: '#3a1410', lightLevel: 0.85 },
  monsters: { entries: [] },
  loot: { entries: [] },
}
```

## Implementation tasks

### Phase 1 — Type rewrite

- [x] Rewrite `src/map/generation/theme.ts` to the new `Theme` /
      `TileBinding` / `ValidationProfile` / `AmbientStyle` /
      `ScalableNumber` / `ConfiguredStep` shape.
- [x] Update `src/map/generation/index.ts` exports.
- [x] Update Layer 3's V0 `stone-dungeon-v0` reference to the new
      shape, renamed to `stone-dungeon` (drop `-v0` since it's the
      real one now). Verify Layer 3 callsite still compiles
      against the new `applyTheme` signature.

### Phase 2 — Binding resolution

- [x] Implement `resolveTile(role, cell, binding, rng)` in a new
      `src/map/generation/binding.ts` module:
  - Simple `TileId` → return.
  - `WeightedTiles` → pick by `cell.visualSeed`-seeded `rng`.
  - Variant-keyed map → look up `binding[cell.variant]`; fall through to
    `default`; if no `default`, return `{ error }`.
  - Decoration overlay: if `cell.decoration` is present, the
    renderer composites a second tile resolved against the
    `Decoration` binding using `cell.decoration.variant` (same lookup
    rules). The overlay does not affect the base-tile resolution.
- [x] Wire `applyTheme` in `theme.ts` to call `resolveTile` for
      every cell. On any cell error, propagate.
- [x] Tests: each binding form happy-path, variant-keyed-default fallback,
      variant-keyed-no-default error, decoration overlay resolution,
      weighted distribution (statistical check across N seeds is
      fine, doesn't need to be exact).

### Phase 3 — Depth scaling

- [x] Implement `evaluateScalable(value, depth)` in
      `src/map/generation/scalable.ts`:
  - Number → return as-is.
  - `ScalableNumber` → `clamp(base + (perDepth ?? 0) * depth, min, max)`.
  - Recursively walk `params` objects so generators receive plain
    numbers.
- [x] Tests: `{ base: 6, perDepth: 0.5, max: 14 }` at depth 0, 5,
      20, 100 → expected values.

### Phase 4 — Generator registry + factory

- [x] Add `src/map/generation/generator-registry.ts`:
  `registerGenerator(id, factory)` / `buildGenerator(id, params)`.
- [x] Move existing generator registrations
      (`rooms_corridors`, `place_stairs`) to call
      `registerGenerator` at module load.
- [x] Add **stub V1 generators** required by `volcanic`:
  - `cellular_automata`: well-known fill + smooth algorithm.
    Simple V1 implementation (no rooms, no extras). Documented
    as upgradeable.
  - `lake`: floods a region of cells with `Surface` role + the
    `surface` variant from params, using a flood-fill from a seeded
    starting point until `sizeRatio * floor count` is reached.
- [x] Tests for both generators: produce the expected role
      distribution for fixed seeds (cellular_automata: floor-cell
      count within ±5% of `floorRatio × area` over 20 seeds; lake:
      contiguous Surface region count and total Surface cell count
      within tolerance over 20 seeds).
- [x] Calibrate `cellular_automata` and `lake` parameter defaults
      so that the `volcanic` theme (combining both + the validation
      profile in Phase 7) passes within 1 retry attempt for ≥90%
      of 100 random seeds. **If this target is unreachable with
      stub generators, the fallback is to defer `volcanic` to a
      follow-up plan and ship `stone-dungeon` only**; this
      decision is made before Phase 7 starts.

### Phase 5 — Validation profile runner

- [x] Add `src/map/generation/validation.ts`:
  `validateGrid({ tiles, spawn, stairs, profile, tileRegistry })`.
  Returns `null` on pass, `{ error: string, code: string }` on fail.
  The runner calls `tileRegistry.get(tileId).passable` to determine
  walkability — it never assumes a hard-coded passability set, so
  themes can introduce new walkable tiles (lava, ice) without
  patching the validator.
- [x] Implement checks:
  - `requireConnected`: BFS from spawn over cells where
    `tileRegistry.get(grid[y][x]).passable === true`; fail if any
    such walkable cell is unreachable.
  - `stairsReachable`:
    - `'always'`: stairs cell must be in the BFS reachable set.
    - `'unlessBlockedBy`: BFS treats `blockedBy` tile ids as
      impassable; stairs must still be reachable.
  - `minWalkableRatio` / `maxWalkableRatio`: walkable cell count
    / total cell count.
  - `minLoopCount`: count cycles in the floor graph (V1: simple
    "extra edges over a spanning tree" estimate).
  - `maxDeadEnds`: count cells with exactly one walkable neighbour.
- [x] Replace Layer 3's `connectors` generator with calls to
      `validateGrid` after `applyTheme`. The orchestrator now
      produces tiles and validates after; `connectors` step is
      deleted. **L4 owns this deletion** (per L3's connectors-
      lifecycle note): remove
      `src/map/generation/generators/connectors.ts` and its test
      file as part of this phase, and drop the step from the
      `stone-dungeon` pipeline shipped in Phase 7.
- [x] Tests per check: synthetic grid passes; synthetic grid fails
      with the expected error code.

### Phase 6 — Regeneration retry + Layer 5 hook

- [x] Update `runTheme` to:
  1. Build pipeline from theme + depth-evaluated params.
  2. Call `runPipeline` → `applyTheme` → `validateGrid`.
  3. On validation failure, increment seed (or use a sub-RNG for
     attempt salt) and retry up to `maxRegenerationAttempts`.
  4. After budget exhaustion, return `{ error }` with the last
     validation message and attempt count.
  5. After validation succeeds, call Layer 5's `runPopulation`
     (no-op if Layer 5 hasn't landed yet — see "L4↔L5 interface"
     below).
- [x] Determinism note: retries must be deterministic given
      original seed (`attemptSeed = mixSeed(seed, attemptNumber)`),
      not wall-clock random.
- [x] Tests: theme that always fails validation exhausts budget
      and returns expected error; theme that fails first 2
      attempts then passes succeeds at attempt 3.

#### L4↔L5 interface

`RunThemeConfig` gains a required `world: World` field (the live
ECS world entities will spawn into). `RunThemeResult` gains a
`population` field with the populator reports:

```ts
export interface RunThemeConfig {
  width: number;
  height: number;
  seed: number;
  depth: number;
  themeId: string;
  world: World;                                  // L4↔L5 hand-off
  maxRegenerationAttempts?: number;              // default 8
}

export interface RunThemeResult {
  tiles: TileId[][];
  spawn: { x: number; y: number };
  stairs: { x: number; y: number };
  population: Record<string, PopulatorReport>;   // L5 reports
}
```

After validation succeeds, `runTheme` calls `runPopulation` like
this:

```ts
const popResult = runPopulation(theme, {
  world: config.world,
  spawn,           // from PipelineResult
  stairs,          // from PipelineResult
  seed: config.seed,
  depth: config.depth,
  roleMap,         // from runPipeline's intermediate state
  width: config.width,
  height: config.height,
});
return { tiles, spawn, stairs, population: popResult.reports };
```

Until Layer 5 lands, `runPopulation` is a no-op stub returning
`{ reports: {} }` so this plan is independently mergeable.

### Phase 7 — Theme registry + integration

- [x] Add `src/map/generation/theme-registry.ts`:
  `registerTheme(theme)` / `getTheme(id)` (throws on miss).
- [x] Register `stone-dungeon` and `volcanic` from
      `src/map/generation/themes/index.ts`. Bootstrap import in
      `src/main.tsx` (alongside Layer 2's tile-registry defaults).
- [x] Replace the Layer 3 callsite in `src/map/game-map.ts`
      (`generateDungeon`) with `runTheme({ themeId:
      'stone-dungeon', depth, … })`. The current game has no
      depth concept yet; pass `depth: 0` until depth tracking
      lands.
- [x] Manual smoke test: run the game with `themeId:
      'stone-dungeon'`. Visually identical to pre-plan Layer 3
      output for the same seed. Then swap to `themeId: 'volcanic'`
      via a one-line dev hack and confirm a lava-pocked cave
      generates with stairs reachable around the lava.

### Phase 8 — Docs

- [x] Update `docs/agent/README.md`:
  - Themes live in `src/map/generation/themes/`.
  - Theme registry entrypoint:
    `src/map/generation/theme-registry.ts`.
  - Validation profile runner:
    `src/map/generation/validation.ts`.
  - `connectors` generator was removed; validation runs after
    theme.
- [x] Update architecture-doc Layer 4 status notes with what V1
      ships vs what's deferred (population executor, ambient
      renderer, prefab stamping, full generator catalog).
- [x] Update pipeline companion doc: `cellular_automata` and
      `lake` are now shipped as V0 stubs; `connectors` step is
      replaced by post-theme validation.

## Validation steps

- [x] `npm run typecheck` — clean.
- [x] `npm test` — all new tests pass; existing Layer 3 tests
      adapted to the new `runTheme` entrypoint.
- [x] Manual: launch the game on `stone-dungeon`. No visual
      regression vs Layer 3 output. Walk the dungeon, stairs
      work.
- [x] Manual: launch the game on `volcanic` (dev override). Map
      has lava lakes; stairs reachable around them; visual layout
      reads as a cave, not a room-and-corridor dungeon.
- [x] Determinism: same `(themeId, seed, depth)` produces same
      dungeon. Same `(themeId, seed, depth)` after a validation
      retry produces the same retried-and-passed dungeon.
- [x] Failure path: a synthetic theme with impossible validation
      bounds (`minWalkableRatio: 0.99`) returns
      `{ error: 'regeneration budget exhausted' }` (or similar)
      after N attempts.

## Files touched

New:

- `src/map/generation/binding.ts`
- `src/map/generation/binding.test.ts`
- `src/map/generation/scalable.ts`
- `src/map/generation/scalable.test.ts`
- `src/map/generation/generator-registry.ts`
- `src/map/generation/generator-registry.test.ts`
- `src/map/generation/validation.ts`
- `src/map/generation/validation.test.ts`
- `src/map/generation/theme-registry.ts`
- `src/map/generation/theme-registry.test.ts`
- `src/map/generation/run-theme.ts` (orchestrator façade)
- `src/map/generation/run-theme.test.ts`
- `src/map/generation/generators/cellular-automata.ts`
- `src/map/generation/generators/cellular-automata.test.ts`
- `src/map/generation/generators/lake.ts`
- `src/map/generation/generators/lake.test.ts`
- `src/map/generation/themes/stone-dungeon.ts`
- `src/map/generation/themes/volcanic.ts`
- `src/map/generation/themes/index.ts` (re-exports + registers)

Edited:

- `src/map/generation/theme.ts` — rewritten to new shape
- `src/map/generation/orchestrator.ts` — takes theme + depth,
  delegates to `run-theme`
- `src/map/generation/index.ts` — exports updated
- `src/map/game-map.ts` — `generateDungeon` calls `runTheme`
- `src/main.tsx` — import theme registry bootstrap
- `src/map/game-map.test.ts` — uses new entrypoint

Deleted (per pre-1.0 cleanup):

- `src/map/generation/generators/connectors.ts` — replaced by
  validation.ts (the verify-only V0 connectors merges into the
  validation runner)
- `src/map/generation/generators/connectors.test.ts`

Docs:

- `docs/agent/README.md`
- `docs/gamedesign/research/map-generation-architecture.md`
  (status notes only)
- `docs/gamedesign/research/map-generation-pipeline.md`
  (status notes only)

## Risks and mitigations

| Risk | Mitigation |
|---|---|
| Variant-keyed binding error path swallows generator bugs | `applyTheme` failure includes role, variant, and theme id; orchestrator surfaces it without retry. Validation retries are only triggered by `validateGrid` failures, not by binding errors. |
| Depth scaling math drifts from architecture-doc spec | One central `evaluateScalable` function with table-driven tests covering each clamp combination. |
| `cellular_automata` / `lake` V0 stubs produce ugly maps that fail validation often | Tune defaults so the volcanic theme passes validation in ≥90% of seeds (measured by running 100 seeds in test). If retry budget is regularly exhausted, the stubs need rework before merge. |
| Validation runner perf on large maps | V1 maps are 80×60 = 4800 cells (`MAP_WIDTH` / `MAP_HEIGHT` in `src/config/constants.ts`). BFS / connected-components are linear; not a concern. |
| Population fields on `Theme` go stale before Layer 5 lands | Type the SpawnTable as `{ entries: ReadonlyArray<unknown> }` placeholder; Layer 5 will tighten without breaking Theme consumers (only the executor reads `entries`). |
| `volcanic`'s `cellular_automata + lake` flow may not reach connectivity reliably | The validation runner with `unlessBlockedBy: ['lava', 'chasm']` is the safety net. If too unreliable, add a final `connectors`-style carve-back generator — but ship without it first. |
| Orchestrator now has retry loop; non-determinism risk | `attemptSeed = mix(seed, attempt)` is pure; tested explicitly. |

## Definition of done

- `Theme` shape matches the architecture doc V1 spec.
- Binding resolution handles simple, weighted, and variant-keyed forms
  correctly, including default fallback and no-default error.
- Depth scaling evaluates via `ScalableNumber` with clamp
  semantics.
- `ValidationProfile` runner enforces all six profile fields with
  per-check error codes.
- Two themes (`stone-dungeon`, `volcanic`) registered and runnable.
- `runTheme` retries on validation failure up to a fixed budget,
  deterministically.
- `connectors` generator gone; validation runs as a post-theme
  step.
- The runnable game on `stone-dungeon` is visually unchanged
  vs. Layer 3 output.
- The runnable game on `volcanic` produces a recognisable lava-cave
  dungeon with reachable stairs.
- All new code has tests; existing tests pass.
- Architecture and pipeline docs reflect implemented-vs-deferred
  status.
