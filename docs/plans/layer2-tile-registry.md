# Plan: Layer 2 — Tile Registry

Migrate from the closed `TileType` enum + small material palette in
`src/types/tile.ts` to a data-driven tile registry, per
[map-generation-architecture.md](../gamedesign/research/map-generation-architecture.md)
Layer 2. The current generator stays unchanged behaviourally — this plan
swaps the **representation** (Tile shape, what kinds exist) without
swapping the **production** (the room-corridor generator still produces
the same dungeons).

This plan is independent of the Layer 1 autotile plan and the future
Layer 3 role/pipeline plan. It can ship before either; in fact it
should, since Layer 3 will assume the registry exists.

Pre-1.0 reminder (per `AGENTS.md`): the current `generateDungeon` is
prototype test code. Save format breaks freely. There is no migration
path for old saves — bump `SAVE_VERSION` and move on.

## Summary

Replace the closed `TileType` enum with a registry of `TileDef` entries.
Each tile is identified by a string id (e.g. `'flagstone_floor'`,
`'basalt_wall'`, `'stairs_down'`). The on-map `Tile` shape collapses to
`{ tileId, visible, explored, visualSeed }` — gameplay properties
(`passable`, `blocksSight`, `movementCost`, triggers) are read from the
registry by id at runtime. The legacy material palette is folded into
the tile defs as `tint` / `darkTint` per-tile.

## Requirements (EARS)

- WHEN game code reads a tile's gameplay property (passable, blocks
  sight, movement cost), THE SYSTEM SHALL look it up via
  `getTileDef(tile.tileId)` from the registry, not from a switch on
  enum values.
- WHEN map generation places a tile, THE SYSTEM SHALL store the
  registered tile id, not an enum value or a material id.
- WHEN a tile mutates at runtime (open door, dig wall, freeze water),
  THE SYSTEM SHALL swap `tile.tileId` to a different registered tile
  id; no separate state slot is used.
- WHEN a save is loaded with a `tileId` that isn't in the registry,
  THE SYSTEM SHALL fail loudly at load time with a clear error
  identifying the missing id.
- IF the renderer needs an out-of-FOV variant tint, THEN THE SYSTEM
  SHALL read `darkTint` from the tile def, not from a separate
  material lookup.
- WHILE the migration is in progress, THE SYSTEM SHALL maintain
  identical visible behaviour for the existing dungeon (same rooms,
  same corridors, same colours, same gameplay).
- WHEN a tile's `tileId` is swapped at runtime (door opens, wall is
  dug), THE SYSTEM SHALL invalidate any cached derived state for
  that cell (pathfinding cost grids, FOV opacity grids). The current
  game caches none of these, so this requirement is satisfied
  trivially today; it is recorded so future cache layers honour it.

## Scope

In scope:

- New `TileDef` shape and registry module.
- Replace `Tile` shape: `{ tileId, visible, explored, visualSeed }`.
- Register the existing 3 tile kinds (`flagstone_floor`, `basalt_wall`,
  `stairs_down`) with current colours baked in as `tint` / `darkTint`.
- Add a few additional tiles for near-future use (water, lava, chasm,
  oak_door_closed, oak_door_open) so the registry has more than the
  legacy three by the end of this plan. These won't be placed by the
  current generator, but they'll be ready for Layer 3.
- Migrate every `TileType.X` reference in the codebase to the new
  string-id shape.
- Delete `defaultMaterialForTileType`, `getTerrainMaterial`,
  `terrainMaterialTintSources`, `mergeTerrainMaterials`, and the
  `DEFAULT_TERRAIN_MATERIALS` / `DEFAULT_TILE_MATERIALS` constants.
- Drop the `materialId` field on `Tile` (terrain material — replaced
  by tint living on the tile def).
- **Keep** `Renderable.materialId` as-is. It is for **entity**
  materials (items: "iron dagger", "steel breastplate") and is
  unrelated to terrain material. Do not touch it.
- Bump `SAVE_VERSION`. No save migration code.
- Update tests.

Out of scope (deferred):

- Layer 1 autotile work (separate plan).
- Layer 3 role-based generation pipeline (the current room-corridor
  generator is wrapped at Layer 3; until then, it just emits tile ids
  directly).
- A `getTilesByRole(role)` helper on the registry. Layer 3 will need
  to look up which tiles fulfil a given role; whether that helper
  lives on the registry or in the Layer 3 theme module is a Layer 3
  decision. Note recorded as a forward-looking dependency.
- Wiring trigger slots (`onAttemptEnter` / `onEnter` / `onTurn`) and
  tile-swap action metadata (`opensTo` / `revealTo` / `digTo`) into
  the action-executor. This plan defines the slots; consumers come
  later. Initial tile defs that don't use a trigger should **omit**
  the field entirely (don't set it to `null` / `undefined`).
- The `family` field on tile defs (autotile family is sprite-pack data
  per the architecture doc).
- Trigger semantics implementation (`onAttemptEnter` / `onEnter` /
  `onTurn`). The registry has slots for them but the action-executor
  hookup is a follow-up plan.
- Tile-swap action metadata (`opensTo` / `revealTo` / `digTo`) wiring
  into the action system. Slots exist; consumers come later.
- Any new gameplay (lava actually damaging, doors actually opening).
  Pure shape migration.

## TileDef shape (V1)

```ts
export type TileId = string & { __brand: 'TileId' };

export interface TileDef {
  id: TileId;
  name: string;
  sprite: string;              // sprite-pack key

  tint?: string;               // hex colour
  darkTint?: string;           // out-of-FOV variant (replaces darkFgColor)

  passable: boolean;
  blocksSight: boolean;
  movementCost?: number;       // default 1; >1 = difficult terrain

  // Trigger slots (shape only — no executor hookup in this plan)
  onAttemptEnter?: TileEffect;
  onEnter?: TileEffect;
  onTurn?: TileEffect;

  // Tile-swap action metadata (shape only)
  opensTo?: TileId;
  revealTo?: TileId;
  digTo?: TileId;

  flags?: string[];            // 'flammable', 'destructible', 'slippery'
}

export type TileEffect =
  | string                                                          // simple effect id
  | { effect: string; type?: string; amount?: number; [k: string]: unknown };  // structured
```

## On-map Tile shape (V1)

```ts
export interface Tile {
  tileId: TileId;
  visible: boolean;
  explored: boolean;
  visualSeed: number;
}
```

Fields removed from current `Tile`:

- `blocked`, `blocksSight`, `materialId`, `type` — derive via
  `getTileDef(tile.tileId)`.

## Save format change (V1)

Current `SavedMapTile` (per `src/map/game-map.ts` save serialisation):

```ts
{ type: number, materialId?: string, explored: boolean, visualSeed?: number }
```

New `SavedMapTile` (V1):

```ts
{ tileId: string, explored: boolean, visualSeed: number }
```

`visible` is not persisted (recomputed by FOV on load, as today).
No migration code is written; old saves fail load with a save-version
error per the version bump in Phase 5.

Optional perf optimisation deferred: cache `passable` / `blocksSight`
as denormalised fields with invalidation on `tileId` swap. Don't add
unless profiling shows it's needed.

## Registry API

```ts
// src/types/tile-registry.ts
export function defineTile(def: TileDef): void;
export function getTileDef(id: TileId): TileDef;          // throws on miss
export function tryGetTileDef(id: TileId): TileDef | undefined;
export function isPassable(id: TileId): boolean;
export function blocksSight(id: TileId): boolean;
export function getMovementCost(id: TileId): number;      // returns 1 if undefined
```

## Initial registered tiles

```ts
// src/types/tile-registry.defaults.ts
defineTile({ id: 'basalt_wall',     name: 'Basalt wall',
  sprite: 'wall', tint: '#74808a', darkTint: '#252b30',
  passable: false, blocksSight: true });

defineTile({ id: 'flagstone_floor', name: 'Flagstone floor',
  sprite: 'floor', tint: '#595f64', darkTint: '#202326',
  passable: true,  blocksSight: false });

defineTile({ id: 'stairs_down',     name: 'Stairs down',
  sprite: 'stairsDown', tint: '#c9a63a', darkTint: '#4a3a10',
  passable: true,  blocksSight: false });

// New tiles (ready for Layer 3, not placed by current generator)
defineTile({ id: 'water',           name: 'Water',
  sprite: 'liquid_wave', tint: '#3a6fb0', darkTint: '#1a2640',
  passable: true,  blocksSight: false, movementCost: 2 });

defineTile({ id: 'lava',            name: 'Lava',
  sprite: 'liquid_wave', tint: '#d04018', darkTint: '#5a1a08',
  passable: true,  blocksSight: false, movementCost: 3,
  onEnter: { effect: 'damage', type: 'fire', amount: 8 },
  onTurn:  { effect: 'damage', type: 'fire', amount: 4 } });

defineTile({ id: 'chasm',           name: 'Chasm',
  sprite: 'liquid_wave', tint: '#202028', darkTint: '#101014',
  passable: false, blocksSight: false,
  onAttemptEnter: 'fall' });

defineTile({ id: 'oak_door_closed', name: 'Oak door (closed)',
  sprite: 'door',      tint: '#7a5128', darkTint: '#3a2814',
  passable: false, blocksSight: true,
  opensTo: 'oak_door_open' });

defineTile({ id: 'oak_door_open',   name: 'Oak door (open)',
  sprite: 'door_open', tint: '#7a5128', darkTint: '#3a2814',
  passable: true,  blocksSight: false });
```

The Wall/Floor/StairsDown tints reuse the current `DEFAULT_TERRAIN_MATERIALS`
fgColor / darkFgColor values verbatim — no visible regression.

## Implementation tasks

### Phase 1 — Registry module + defaults

- [ ] Create `src/types/tile-registry.ts` with the `TileDef` interface,
      module-level registry, and `defineTile` / `getTileDef` / lookup
      helpers.
- [ ] Create `src/types/tile-registry.defaults.ts` with the 8 initial
      tile defs above. Add `import './types/tile-registry.defaults';`
      to `src/main.tsx` **before** any game module that may call
      `getTileDef` (i.e. before world bootstrap / map generation).
- [ ] `defineTile` must throw on duplicate id to catch accidental
      double-registration during HMR.
- [ ] Add unit tests for the registry: define / lookup / duplicate id
      throws / unknown id throws.

### Phase 2 — New Tile shape

- [ ] Update `src/types/tile.ts`:
  - Replace the file's contents with the new `Tile` interface and
    `TileId` brand.
  - Re-export `TileDef` and registry helpers from `tile-registry.ts`
    for convenience.
  - Delete: `TileType`, `TileMaterialId`, `TileMaterialDefinition`,
    `TerrainMaterialConfig`, `TerrainMaterialPalette`,
    `DEFAULT_TERRAIN_MATERIALS`, `DEFAULT_TILE_MATERIALS`,
    `defaultMaterialForTileType`, `mergeTerrainMaterials`,
    `terrainMaterialTintSources`, `getTerrainMaterial`.
- [ ] Update `src/types/index.ts` to export the new symbols and not
      the deleted ones.

### Phase 3 — Migrate map module

- [ ] Update `src/map/game-map.ts`:
  - `setTile(x, y, tileId, options?)` — accepts a `TileId` string,
    not a `TileType` number.
  - `createTile(tileId, visible)` — same.
  - The room-corridor generator now uses string ids:
    `'flagstone_floor'`, `'basalt_wall'`, `'stairs_down'`.
  - Save serialisation drops `materialId` / `blocked` / `blocksSight`
    fields; loads validate `tileId` against the registry.
- [ ] Update `src/map/test-room.ts` and any other map utilities.
- [ ] Update map unit tests (`game-map.test.ts`, `test-room.test.ts`)
      to use string ids.

### Phase 4 — Migrate consumers

Files identified by full audit (`grep -r 'TileType\.' src/`):

- [ ] `src/systems/action-executor.ts` — replace `tile.type !==
      TileType.StairsDown` with `tile.tileId !== 'stairs_down'`.
- [ ] `src/systems/action-executor.test.ts` — same.
- [ ] `src/game/tile-tooltip.ts` — `tileLabels` record currently maps
      `TileType` enum keys to display names. Replace with lookup via
      `getTileDef(tile.tileId).name`. Drop the `tileLabels` constant
      entirely.
- [ ] `src/game/tile-tooltip.test.ts` — replace `TileType.Wall` /
      `TileType.StairsDown` test setup with string ids.
- [ ] `src/mechanics/auto-path.test.ts` — replace `TileType.Wall` /
      `TileType.Floor` test fixtures with string ids.
- [ ] `src/ui/context-menu-entries.ts` — replace `TileType.Floor` etc.
      with string ids. Function signatures accepting `TileType` change
      to `TileId`.
- [ ] `src/ui/context-menu-entries.test.ts` — same.
- [ ] `src/persistence/save-slots.ts` — audit the `playerMaterialId`
      derivation. If it's reading terrain `materialId`, drop the
      fallback (the player's `Renderable.materialId` is the right
      source). If it's already entity-side, leave it alone.
- [ ] Renderer files (`src/rendering/tile-renderer.ts`,
      `terrain-visuals.ts`, `tiles.ts`) — read `tint` / `darkTint`
      from the tile def via `getTileDef` instead of looking up the
      material palette.
- [ ] `src/rendering/base-renderer.ts` — replace
      `TILE_GLYPHS: Record<TileType, string>` with a lookup via
      `getTileDef(tile.tileId).glyph`. The `TILE_GLYPHS` constant
      can be deleted once both consumers (`ascii-renderer.ts`,
      `tile-renderer.ts`) read from the tile def.
- [ ] **Do not touch** `src/components/renderable.ts`. Its
      `materialId` field is for entity items (e.g. "iron dagger")
      and unrelated to terrain materials.

Phase-4 strategy: do one consumer per commit, run tests, move on.
Don't try to do them all in one go. The compiler will guide via
TS errors after Phase 2's deletions.

### Phase 5 — Save format bump

- [ ] In `src/persistence/save-load.ts`, change `SAVE_VERSION` from
      `0` to `1`. The existing `parseSaveBlob` version check will
      then reject any pre-bump save with a clear error.
- [ ] Update `SavedMapTile` shape and the `serialiseTile` /
      `deserialiseTile` (or equivalent) functions in
      `src/map/game-map.ts` to read/write `tileId` instead of
      `type` + `materialId`.
- [ ] Verify save round-trip with the new tile shape end-to-end
      (write a save, reload, asserts on a known tile).
- [ ] Verify load failure: stash a pre-bump save fixture, attempt
      load, expect a save-version error. (Or document this as
      manual-only verification per pre-1.0 policy.)
- [ ] **Add `worldSeed: number` to the saved game-state shape.**
      Coordinated with Layer 3's seed-origin plan: new games
      allocate it at character creation, loaded games read it,
      and L3's `runPipeline` derives per-floor seeds from it.
      Reject saves missing the field per AGENTS.md (pre-bump
      saves break freely). See
      [layer3-role-pipeline.md § Seed origin & persistence](layer3-role-pipeline.md).
- [ ] No migration code is added per `AGENTS.md` and the explicit
      comment in `src/persistence/migrations.ts`.

### Phase 6 — Sprite-pack `terrainMaterials` cleanup

The current sprite pack schema has a `terrainMaterials` map for
overriding the legacy material palette. That mechanism is obsolete —
tints now live on the tile def, sprite packs no longer override them.

- [ ] Remove the `terrainMaterials` field from `sprite-pack.schema.json`
      (and from `sprite-pack.json` if used).
- [ ] Remove its consumer in `src/rendering/sprite-loader.ts` /
      `sprite-config.ts`.
- [ ] Re-run the renderer tests.

The `terrainVariants` map (weighted floor/wall variants by visualSeed)
is **kept**. That's a separate weighted-pick concern, not material
override.

### Phase 7 — Docs

- [ ] Update `docs/agent/README.md`: tile registry now in
      `src/types/tile-registry.ts`; Tile shape is `{ tileId, visible,
      explored, visualSeed }`; deleted APIs listed under
      "Removed in Layer 2 migration".
- [ ] Update `docs/technical/rendering.md` (if present) with the
      new tint lookup path (registry, not material palette).
- [ ] Update the architecture doc's `Layer 2 — Migration from current
      TileType enum` checklist by ticking off the deletions actually
      performed.

## Validation steps

- [ ] `npm run typecheck` — clean after Phase 4.
- [ ] `npm test` — all tests pass after Phase 4. Zero behaviour change
      in the dungeon walker.
- [ ] Manual: launch the game, walk through a dungeon. Visual
      appearance is identical to pre-change. Stairs work. Walls block
      pathing. Floor doesn't.
- [ ] Save → reload (new save) round-trips correctly.
- [ ] Old save load fails with a clear "save version mismatch"
      message (verify with one stashed pre-bump save).

## Files touched

New:

- `src/types/tile-registry.ts`
- `src/types/tile-registry.defaults.ts`
- `src/types/tile-registry.test.ts`

Edited (representation change):

- `src/types/tile.ts` — slimmed
- `src/types/index.ts` — exports adjusted
- `src/main.tsx` — import tile-registry defaults
- `src/map/game-map.ts` — generator + save/load
- `src/map/game-map.test.ts`
- `src/map/test-room.ts`
- `src/map/test-room.test.ts` (if present)
- `src/game/tile-tooltip.ts` — drop `tileLabels`, use `getTileDef`
- `src/game/tile-tooltip.test.ts`
- `src/systems/action-executor.ts`
- `src/systems/action-executor.test.ts`
- `src/mechanics/auto-path.test.ts`
- `src/ui/context-menu-entries.ts`
- `src/ui/context-menu-entries.test.ts`
- `src/persistence/save-load.ts` — `SAVE_VERSION` 0 → 1
- `src/persistence/save-slots.ts` — audit `playerMaterialId` (only
  edit if it was reading terrain `materialId`)
- `src/rendering/tile-renderer.ts` — read tint from registry
- `src/rendering/terrain-visuals.ts` — same
- `src/rendering/tiles.ts` — same
- `src/rendering/sprite-loader.ts` — drop `terrainMaterials` parsing
- `src/rendering/sprite-config.ts` — drop `TerrainMaterialConfigMap`
- `public/sprite-pack.schema.json` — drop `terrainMaterials` block
- `public/sprite-pack.json` — audit; drop `terrainMaterials` if
  present

Explicitly **NOT** edited:

- `src/components/renderable.ts` — `materialId` is for entity items,
  unrelated to terrain materials.

Docs:

- `docs/agent/README.md`
- `docs/technical/rendering.md` (if exists)
- `docs/gamedesign/research/map-generation-architecture.md` (tick
  migration checklist)

## Risks and mitigations

| Risk | Mitigation |
|---|---|
| Subtle visual regression from tint reorganisation | Initial tile defs reuse current `DEFAULT_TERRAIN_MATERIALS` values verbatim; visual diff should be zero. |
| Confusing `Renderable.materialId` (entity) with terrain `materialId` | Plan explicitly excludes `Renderable` from the migration; terrain `materialId` lives on `Tile` and is removed there. Cross-check before any edit. |
| Many consumer files to migrate | One per commit, lean on the TS compiler to find call sites after Phase 2. |
| Save format break upsets in-progress runs | Pre-1.0 policy explicit in `AGENTS.md`; communicate via release note if shipped. |
| Existing tests assume `Tile.type === TileType.Floor` style | Migration is mechanical — convert to `tile.tileId === 'flagstone_floor'`. |
| Layer 3 may need role lookups not provided by V1 registry | Documented as out-of-scope; Layer 3 plan decides whether to extend registry or add a separate role module. |

## Definition of done

- `TileType` enum and `TileMaterialId` palette are gone from the
  source tree.
- `Tile` is `{ tileId, visible, explored, visualSeed }` everywhere.
- All gameplay code reads tile properties via `getTileDef`.
- 8 tiles registered: 3 legacy + water + lava + chasm + 2 doors.
- Generator produces visually-identical dungeons to pre-change.
- All tests pass; new save format works; old saves fail loudly.
- Architecture doc Layer 2 migration section reflects the actual
  deletions performed.
