# Plan: Layer 3 — Role-Based Generator Pipeline

Wrap the existing room-corridor generator (and any future generators)
behind the role-based pipeline described in
[map-generation-architecture.md](../gamedesign/research/map-generation-architecture.md)
Layer 3 and
[map-generation-pipeline.md](../gamedesign/research/map-generation-pipeline.md).

After this plan, the dungeon is produced as a sequence of generator
steps that each emit a `RoleCell` grid, which a theme then resolves
into the `TileId` grid that Layer 2 expects. The current
single-generator output is preserved (same dungeon, same gameplay)
but is now produced via the new pipeline as a single-step pipeline
config.

This plan **depends on Layer 2** (the tile registry must exist before
the theme can resolve roles to tile ids). It does **not** depend on
Layer 1.

Pre-1.0 reminder per `AGENTS.md`: aggressive cleanup is fine; the
current `generateDungeon` function is throwaway prototype code and
will be replaced wholesale by the pipeline.

## Summary

Introduce a `RoleCell` intermediate grid (one cell per map tile), a
`Generator` interface (each generator declares its contract:
`writes`, `writeMode`, `readBase?`, `requires?`, `produces?`), an
`Orchestrator` that runs a sequence of generators in order, and a
`Theme` that maps roles to `TileId`s. Replace the current
`generateDungeon` callsite with an orchestrator invocation using a
single-step pipeline configured with the existing room-corridor
algorithm, now reframed as a `Generator` implementation. Ship one
theme: `stone-dungeon-v0`. Add a `connectors` step at the end of the
pipeline that ensures the stairs are reachable.

This is a **structural** rewrite of `src/map/game-map.ts` generation
code; no new dungeons, no new tiles placed, no behaviour change in
the runnable game.

## Requirements (EARS)

- WHEN map generation runs, THE SYSTEM SHALL execute a sequence of
  `Generator` steps in declared order, each producing or modifying
  a `RoleCell` grid.
- WHEN a generator declares its contract (`writes`, `writeMode`,
  `requires`, `produces`), THE SYSTEM SHALL validate that contract
  against the orchestrator's running state before executing the
  step (e.g. fail if a step requires a role no prior step produced).
- WHEN all generator steps complete, THE SYSTEM SHALL apply a `Theme`
  to the final `RoleCell` grid to produce a `TileId` grid, then build
  the runtime `Tile[][]` consumed by `GameMap`.
- WHEN a theme cannot resolve a role for a given cell (no rule
  matches), THE SYSTEM SHALL fail at generation time with a clear
  error identifying the role and cell context.
- IF the connectivity check after generation finds the stairs
  unreachable from the player spawn, THEN THE SYSTEM SHALL fail
  with a clear error rather than silently producing a broken map.
- WHEN `runPipeline` is invoked with a `seed`, THE SYSTEM SHALL
  fork a single deterministic PCG-style RNG instance from that
  seed, expose it on `GeneratorContext.rng`, and pass the same
  instance to every generator in the pipeline so two runs with the
  same seed produce byte-equal results.
- WHEN the orchestrator extracts the spawn position from a
  completed `RoleGrid`, THE SYSTEM SHALL scan in deterministic
  row-major order (y ascending, x ascending) and return the first
  cell whose role is `Floor`. IF no `Floor` cell exists, THE
  SYSTEM SHALL return an error.
- IF `runPipeline` returns an error (contract violation, theme
  failure, connectivity failure, or no-floor), THEN the caller in
  `game-map.ts` SHALL retry up to a fixed budget (default 8) with
  derived seeds (`seed + attempt`) before propagating the failure.
  Retry is **caller-side**, not orchestrator-side, to keep
  `runPipeline` pure.
- WHILE this plan is in scope, THE SYSTEM SHALL produce dungeons
  that are visually and gameplay-equivalent to the pre-plan
  generator (same room sizes, same corridor style, same sprite
  output, same connectivity). The pipeline is the new producer;
  the dungeon is unchanged.

## Scope

In scope:

- New `RoleCell` shape and grid type.
- New `Generator` interface and step contract types
  (`{ writes, writeMode, readBase?, requires?, produces? }`).
- New `Orchestrator` module that runs a step sequence and validates
  contracts.
- New `Theme` interface and one default theme implementation
  (`stone-dungeon-v0`) covering `Wall` / `Floor` / `StairsDown`
  roles, mapping to existing tile ids.
- One generator implementation: `rooms_corridors` — a thin wrapper
  around the existing room-corridor algorithm, now writing
  `RoleCell` instead of `Tile`.
- One generator: `place_stairs` — places a `StairsDown` role in a
  reachable floor cell (currently inlined in `generateDungeon`).
- One generator: `connectors` — runs after primary terrain steps,
  verifies connectivity from spawn to all required points, fails
  the build if unreachable. (V0 verification only — no carve-back
  logic; if unreachable, the seed is rejected and the orchestrator
  returns an error.)
- Replace the `generateDungeon` callsite with the orchestrator,
  using a single pipeline config equivalent to today's behaviour.
- Tests covering: orchestrator contract validation, theme
  resolution success and failure, end-to-end pipeline produces a
  dungeon matching pre-plan snapshot (same seed → similar dungeon
  shape; exact equality not required, since the algorithm is
  the same but call structure differs).

Out of scope (deferred):

- Composition modes other than `paint-fresh` and `overlay`. Carve
  and stamp can be added without breaking the contract.
- Themes beyond `stone-dungeon-v0`. Volcanic, ice, etc. are content
  work, not pipeline work.
- Generator catalog beyond the three listed above. Cellular
  automata, BSP, drunkard walk, lake, prefab stamp, decorate
  scatter, corridor widen are documented in the pipeline doc as
  future generators; this plan ships only what's needed to replace
  current behaviour.
- Validation profiles on themes (the
  `ValidationProfile { minWalkable, maxWalkable, requireConnected,
  requireStairs }` field documented in the architecture doc). The
  current `connectors` step does the equivalent of
  `requireConnected + requireStairs` inline; full validation
  profiles can be added when there's a second theme to validate
  against.
- Population (Layer 5 — entity placement). Current `generateDungeon`
  does not handle entity spawning either; that stays unchanged.
- Any new gameplay tiles placed on the map (water/lava/doors etc.
  registered by Layer 2 are unused by this pipeline V0).
- Multi-level / region-based generation. V0 generates one level
  per call as today.

## Types

```ts
// src/map/generation/roles.ts
export type Role =
  | 'Wall'
  | 'Floor'
  | 'Surface'
  | 'Decoration'
  | 'Door'
  | 'StairsUp'
  | 'StairsDown'
  | 'Vault';

export interface RoleCell {
  role: Role;
  /** Primary discriminator for tile binding, role-relative. Examples:
   *  - role=Surface: 'water' | 'lava' | 'ice' | 'chasm' | …
   *  - role=Floor:   'natural' | 'structural'
   *  - role=Wall:    'natural' | 'structural' | 'secret_door' (look-alike) */
  variant?: string;
  /** Free-form metadata for L4 validation profiles and L5 populator
   *  filters (e.g. 'shrine', 'corridor'). Distinct from `variant`, which
   *  drives tile binding. */
  tags?: ReadonlyArray<string>;
  /** Optional decoration overlay rendered as a separate pass on top
   *  of the base tile. Does not replace the cell's role — pathfinding
   *  and base-tile binding still use the outer `role` / `variant`. */
  decoration?: { role: 'Decoration'; variant?: string };
}

export type RoleGrid = RoleCell[][];   // [y][x]
```

```ts
// src/map/generation/generator.ts
export type WriteMode = 'paint-fresh' | 'overlay' | 'carve' | 'stamp';

export interface GeneratorContract {
  writes: Role[];                 // roles this step may produce
  writeMode: WriteMode;
  readBase?: Role[];              // roles this step reads from prior steps
  requires?: Role[];              // roles that must exist before this step runs
  produces?: Role[];              // roles guaranteed after this step
}

export interface GeneratorContext {
  width: number;
  height: number;
  /**
   * Seeded PCG-style RNG returning a float in [0, 1). Forked once
   * by `runPipeline` from the pipeline's `seed` and shared across
   * every step, so step order is the only nondeterminism source.
   */
  rng: () => number;
  grid: RoleGrid;                 // mutable working grid
  // Future: regions, prefab library, theme reference
}

export interface Generator {
  readonly id: string;
  readonly contract: GeneratorContract;
  run(ctx: GeneratorContext): void | { error: string };
}
```

```ts
// src/map/generation/theme.ts
import type { TileId } from '../../types/tile';
import type { Role, RoleCell } from './roles';

export interface ThemeRule {
  matches: (cell: RoleCell) => boolean;
  tileId: TileId;
}

export interface Theme {
  readonly id: string;
  readonly rules: ReadonlyArray<{
    role: Role;
    rules: ReadonlyArray<ThemeRule>;  // first match wins
  }>;
}

export function applyTheme(
  theme: Theme,
  grid: RoleGrid
): { tiles: TileId[][] } | { error: string };
```

```ts
// src/map/generation/orchestrator.ts
export interface PipelineConfig {
  width: number;
  height: number;
  seed: number;
  steps: Generator[];
  theme: Theme;
}

export interface PipelineResult {
  tiles: TileId[][];
  spawn: { x: number; y: number };
  stairs: { x: number; y: number };
}

export function runPipeline(
  config: PipelineConfig
): PipelineResult | { error: string };
```

## Theme: `stone-dungeon-v0`

```ts
{
  id: 'stone-dungeon-v0',
  rules: [
    { role: 'Wall',       rules: [{ matches: () => true, tileId: 'basalt_wall' }] },
    { role: 'Floor',      rules: [{ matches: () => true, tileId: 'flagstone_floor' }] },
    { role: 'StairsDown', rules: [{ matches: () => true, tileId: 'stairs_down' }] },
  ],
}
```

Three rules, each matching unconditionally. Mirrors today's behaviour
exactly. `Surface` / `Decoration` / `Door` / `StairsUp` / `Vault` are
**not** in the rule set — if a generator emits them in V0, theme
resolution fails fast with a clear error.

## Pipeline config replacing today's generator

```ts
const config: PipelineConfig = {
  width, height, seed,
  steps: [
    new RoomsCorridorsGenerator({ minRooms: 6, maxRooms: 12, /* … */ }),
    new PlaceStairsGenerator(),
    new ConnectorsGenerator(),
  ],
  theme: stoneDungeonV0,
};
```

`RoomsCorridorsGenerator.contract`:

```ts
{
  writes: ['Wall', 'Floor'],
  writeMode: 'paint-fresh',
  produces: ['Wall', 'Floor'],
}
```

`PlaceStairsGenerator.contract`:

```ts
{
  writes: ['StairsDown'],
  writeMode: 'overlay',
  requires: ['Floor'],
  produces: ['StairsDown'],
  readBase: ['Floor'],   // picks a floor cell to overwrite
}
```

`ConnectorsGenerator.contract`:

```ts
{
  writes: [],
  writeMode: 'overlay',
  requires: ['Wall', 'Floor', 'StairsDown'],
}
```

V0 connectors only **verifies**; it does not carve. If verification
fails, the generator returns `{ error }` and the orchestrator
propagates it. The caller in `game-map.ts` retries with derived
seeds (`seed + attempt`) up to a fixed budget (default 8) before
surfacing the failure. `runPipeline` itself stays pure and never
retries internally.

### Seed origin & persistence

`runPipeline(seed)` and `runTheme(seed)` (Layer 4) are deterministic
*given* a seed — but no plan in this set prescribed where the seed
comes from in production. This section closes that gap.

**Source of truth.** The current `generateDungeon` uses
`Math.random()` directly and is non-deterministic. This plan
replaces that with a single `worldSeed: number` carried in save
data. New games allocate `worldSeed = (Date.now() ^
Math.floor(Math.random() * 0x7fffffff)) >>> 0`. Loaded games read
`worldSeed` from the save file. The seed is never re-derived after
character creation.

**Per-floor seed derivation.** The seed passed into `runPipeline`
for floor `d` is derived from the world seed and the depth so that
revisiting a floor (in a future re-entry mechanic) regenerates
identically:

```ts
floorSeed(worldSeed, depth) =
  hash32(worldSeed, depth);   // any decent 32-bit mixer; e.g.
                               // PCG advance on (worldSeed, depth)
```

The mixer must be referentially stable across releases (locked by
a snapshot test at L3 merge). Caller-side retry within `game-map.ts`
uses `seed + attempt` per the EARS req above; that derivation
stacks on top of `floorSeed`.

**Save format coordination with L2.** Layer 2's `SAVE_VERSION 0 → 1`
bump folds in the `worldSeed` field (along with its tile-id
migration). Pre-bump saves are rejected per AGENTS.md. The L2 plan
gains one task in its Phase 5: add `worldSeed: number` to the saved
game-state shape; reject saves missing it.

**What this unlocks.**

- Layer-boundary snapshot tests now cover production runs, not
  just CI: a (`worldSeed`, `depth`) pair locks the entire chain
  L3→L4→L5.
- Re-entering a previously-visited floor regenerates the same
  layout (foundation for any future "town hub" / "stairs back up"
  mechanic; not used in V1).
- A "Seed" UI on character creation (set `worldSeed` from a user
  string) becomes a one-line addition; deferred from V1 but
  costless to keep the door open.

**What this does *not* do.** Entity ids, ECS turn order, AI
decisions, and player input are *not* covered by `worldSeed`.
Those continue to use whatever non-determinism is already in
place. Determinism is scoped to map *generation* only.

### `GameMap.rooms[]` transition window

Current `GameMap` carries a `rooms: Room[]` array populated by
`generateDungeon`. Consumers include `game.ts` (player spawn,
populator iteration, level transition), `save-load.ts`
(serialisation), and tests. After L3, `runPipeline` returns
`{ tiles, spawn, stairs }` with no rooms array — and themes like
`cellular_automata` (added in L4) have no rooms at all.

**Decision**: `GameMap.rooms` becomes optional and theme-conditional.

- The L3 stand-in `rooms_corridors` generator continues to populate
  `rooms[]` as a side channel (the orchestrator carries it through
  on `PipelineResult` as an optional field, alongside the role
  grid). This keeps `stone-dungeon-v0` byte-equal to current
  output and avoids touching `save-load.ts` consumers in L3.
- Themes whose generators don't produce rooms (cellular automata,
  drunkard's walk, …) leave `rooms` empty. L5 populators must
  not assume `rooms.length > 0`; the existing per-room iteration
  in `populateRoom` becomes a fallback used only when rooms exist.
- The save format keeps `rooms?: Room[]` (optional) through V1.
  Removing it entirely is deferred until all consumers have been
  migrated to spawn/stairs + tile-flag iteration; that migration
  is out of scope for this five-plan set.

Concretely: L3 ships `PipelineResult` as
`{ tiles: RoleGrid, spawn: Vec2, stairs: Vec2, rooms?: Room[] }`,
and `RunThemeResult` (L4) and the L5 placement context inherit the
same optional field.

### Connectors lifecycle

This plan introduces `ConnectorsGenerator` as a real pipeline step.
Layer 4 replaces it with a post-`applyTheme` validation runner that
uses `TileDef.passable` for proper walkability checks. **Layer 4
owns the deletion** of `src/map/generation/generators/connectors.ts`
and its tests; Layer 3 ships connectors as a temporary V0 stand-in
so this plan is independently mergeable. The L4 plan's Phase 5
spells this out.

## Implementation tasks

### Phase 1 — Types and module skeleton

- [ ] Create `src/map/generation/roles.ts` with `Role`, `RoleCell`,
      `RoleGrid` types.
- [ ] Create `src/map/generation/generator.ts` with `Generator`,
      `GeneratorContract`, `GeneratorContext`, `WriteMode` types.
- [ ] Create `src/map/generation/theme.ts` with `Theme`, `ThemeRule`,
      `applyTheme` function.
- [ ] Create `src/map/generation/orchestrator.ts` with
      `PipelineConfig`, `PipelineResult`, `runPipeline` function.
- [ ] Create `src/map/generation/index.ts` barrel re-exporting the
      public surface.
- [ ] Add unit tests for `applyTheme`: matching cell → correct tile
      id; unmatched role → `{ error }` with role + cell context.

### Phase 2 — Orchestrator + contract validation

- [ ] Implement `runPipeline`:
  - Initialise empty `RoleGrid` (every cell `{ role: 'Wall' }`).
  - For each step, validate contract against current grid state:
    - `requires` roles must be present in the grid.
  - Run the step.
  - After step completes, verify `produces` roles are now present.
  - On any contract violation or step error, return `{ error }`.
- [ ] After all steps, call `applyTheme`. On error, propagate.
- [ ] Extract `spawn` and `stairs` positions from the role grid:
      spawn is the first cell with role `Floor` in row-major order
      (y ascending, then x ascending); stairs is the sole cell
      with role `StairsDown`. Missing-floor or missing-stairs
      surfaces as an error from `runPipeline`.
- [ ] Unit tests for the orchestrator:
  - Empty pipeline → all-wall grid + theme error (no Floor exists,
    so spawn extraction fails).
  - Single Floor-producing step → succeeds.
  - Step requires `Door` but no prior step produces it → error.
  - Step's `produces` not found in grid after run → error.

### Phase 3 — RoomsCorridorsGenerator

- [ ] Move the room-corridor algorithm out of `generateDungeon` in
      `src/map/game-map.ts` and into
      `src/map/generation/generators/rooms-corridors.ts`.
- [ ] The generator writes `Floor` for room and corridor cells,
      leaves `Wall` everywhere else.
- [ ] No more `setTile` / `createTile` calls; algorithm operates on
      `RoleGrid`.
- [ ] Unit tests: given fixed seed + dimensions, produces a grid
      with the expected number of floor cells (snapshot test, not
      exact equality).

### Phase 4 — PlaceStairsGenerator + ConnectorsGenerator

- [ ] Implement `PlaceStairsGenerator`: scan grid for floor cells,
      pick one (deterministic by seed), overlay `StairsDown` role.
      Mirrors today's stair placement logic.
- [ ] Implement `ConnectorsGenerator`: BFS from a fixed start floor
      cell (e.g. lowest-x lowest-y); count reachable floor cells;
      verify the `StairsDown` cell is reachable. If not, return
      `{ error: 'connectivity check failed' }`.
- [ ] Tests: place stairs in a known seed → expected position;
      connectivity check passes for valid pipeline; fails for
      synthetic disconnected grid.

### Phase 5 — Integrate into game-map

- [ ] Replace the body of `generateDungeon` in
      `src/map/game-map.ts` with:
  - Build the `PipelineConfig` (single dungeon variant for V0).
  - Call `runPipeline`.
  - On error, throw / propagate (caller policy unchanged).
  - Convert `PipelineResult.tiles` (TileId grid) into the
    `GameMap.tiles` (`Tile[][]`) shape, using `createTile` from
    Layer 2's registry-aware module.
  - Apply `spawn` and `stairs` per the result.
- [ ] Delete the now-orphaned room-corridor code from `game-map.ts`.
- [ ] Update `src/map/test-room.ts` to use the orchestrator with a
      one-step pipeline that paints a floor rectangle (or directly
      construct a `Tile[][]` for tests — whichever is simpler).
- [ ] Update `game-map.test.ts` to assert the new generation path
      (pipeline result → game map) succeeds for known seeds.

### Phase 6 — Theme and bootstrap

- [ ] Create `src/map/generation/themes/stone-dungeon-v0.ts`.
- [ ] Register / export it from
      `src/map/generation/themes/index.ts`.
- [ ] No registry needed for V0 (single theme); the pipeline config
      is constructed at the call site with the imported theme.

### Phase 7 — Docs

- [ ] Update `docs/agent/README.md`:
  - Generation now runs through `src/map/generation/` (orchestrator,
    generators, theme).
  - `generateDungeon` is now a thin wrapper around `runPipeline`.
- [ ] Update the architecture doc Layer 3 section's
      "Status / Migration" notes to reflect what's actually
      implemented vs. deferred (Carve/Stamp modes, full generator
      catalog, validation profiles).
- [ ] Update the pipeline companion doc with a note that V0 ships
      only `rooms_corridors`, `place_stairs`, `connectors`, and
      they're documented in the catalog already.

## Validation steps

- [ ] `npm run typecheck` — clean.
- [ ] `npm test` — all generation tests pass; existing game-map
      tests pass with the new pipeline.
- [ ] Manual: launch the game, walk a dungeon. Visually and
      gameplay-wise indistinguishable from pre-plan. Stairs work.
      Walls block. Spawn lands on floor.
- [ ] Determinism: run pipeline with fixed seed, snapshot the
      resulting `Tile[][]`. Re-run, assert byte-equal.
- [ ] Failure path: construct a synthetic generator that emits a
      `Door` role; confirm `applyTheme` fails with a clear error
      mentioning `'Door'` (no theme rule for it in V0).
- [ ] Failure path: construct a synthetic generator with an empty
      pipeline; confirm orchestrator returns an error (no Floor).

## Files touched

New:

- `src/map/generation/roles.ts`
- `src/map/generation/generator.ts`
- `src/map/generation/theme.ts`
- `src/map/generation/orchestrator.ts`
- `src/map/generation/index.ts` (barrel)
- `src/map/generation/generators/rooms-corridors.ts`
- `src/map/generation/generators/place-stairs.ts`
- `src/map/generation/generators/connectors.ts`
- `src/map/generation/generators/index.ts` (barrel)
- `src/map/generation/themes/stone-dungeon-v0.ts`
- `src/map/generation/themes/index.ts` (barrel)
- `src/map/generation/orchestrator.test.ts`
- `src/map/generation/theme.test.ts`
- `src/map/generation/generators/rooms-corridors.test.ts`
- `src/map/generation/generators/place-stairs.test.ts`
- `src/map/generation/generators/connectors.test.ts`

Edited:

- `src/map/game-map.ts` — `generateDungeon` becomes a pipeline
  invocation; room-corridor algorithm moves out
- `src/map/game-map.test.ts` — adjusted for new generation path
- `src/map/test-room.ts` — pipeline-based or direct Tile[][]
  construction

Docs:

- `docs/agent/README.md`
- `docs/gamedesign/research/map-generation-architecture.md`
  (status notes only)
- `docs/gamedesign/research/map-generation-pipeline.md`
  (status notes only)

## Risks and mitigations

| Risk | Mitigation |
|---|---|
| Algorithm extraction subtly changes dungeon output | Lock with snapshot test on a fixed seed before the move; confirm post-move snapshot matches. |
| Contract validation is too strict and rejects valid pipelines | V0 keeps validation minimal: `requires` and `produces` only. No "must not write outside `writes`" enforcement in V0 (deferred). |
| Theme failure when role has no rule | Clear error; theme V0 covers exactly the roles V0 generators emit. Future generators that emit new roles must update the theme. |
| `connectors` V0 fails some seeds the old generator accepted | Use the same start cell convention as the old algorithm; if the old algorithm guaranteed connectivity by construction, the check should always pass. If it fails, the test seed needs updating. |
| `RoleCell` allocation overhead per cell | Acceptable for 80×50 map. If profiling shows a problem, switch to typed-array role storage; not a V0 concern. |

## Definition of done

- `runPipeline` exists, validates contracts, produces a
  `TileId[][]` via `applyTheme`.
- `RoomsCorridorsGenerator`, `PlaceStairsGenerator`,
  `ConnectorsGenerator` implement the `Generator` interface.
- `stone-dungeon-v0` theme resolves all V0 roles.
- `generateDungeon` is a thin wrapper around `runPipeline`.
- The runnable game is visually and behaviourally unchanged.
- All new code has tests; existing tests pass.
- Architecture and pipeline docs reflect implemented-vs-deferred
  status.
- `src/map/game-map.ts` no longer contains the room-corridor
  algorithm body — only the wrapper and `Tile`-grid plumbing.
