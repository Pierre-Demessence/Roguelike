# Plan — Cavern void tile + dynamic per-floor map dimensions (A′)

**Status:** draft
**Owner:** Pierre
**Last updated:** 2026-04-30

## Problem

Volcanic biome generates a giant cavern via cellular automata, but the area
outside the connected floor component is filled with `rough_basalt_wall`
extending to the map edges. Those cells are unreachable, never enter player
FOV, and render as black ("void"). The cavern's outer-perimeter walls
autotile against this same wall family, so they bleed seamlessly into the
black mass — visually the cavern walls look "connected to the void".

A simple bbox crop is rectangular; for irregular CA shapes the bbox corners
still contain unreachable wall pockets, so the bleed persists at those
corners. The fix must be **shape-following**.

## Solution: A′

1. After the floor component is finalized, **dilate** it by `K` tiles
   (8-connected, default `K = 1`) → that set is the cavern's wall ring.
2. Every cell **outside** the dilation becomes a new `void` tile.
3. Crop the grid to the bbox of `(floor ∪ ring)` so wasted void cells at
   the map edges are discarded entirely. Interior void pockets
   (irregular-shape gaps) remain in the grid as `void` tiles.
4. The autotile resolver already returns `null` for OOB neighbors; the new
   `void` tile is in no autotile family, so its neighbor key won't match
   any wall family either. Cavern wall edges expose their outer face on
   both crop boundaries and interior void pockets. Bleed eliminated.

This unblocks the long-standing goal of removing `MAP_WIDTH`/`MAP_HEIGHT`
as engine-wide constants; map dimensions become per-floor and dynamic.

## Design decisions (locked 2026-04-30)

- [x] **Ring thickness `K = 1` default.** Per-theme override via step
  params. K must be `1` for the bleed fix to reach the player view: with
  K≥2, the inner ring wall the player sees still autotile-connects to the
  outer ring wall (same tile family) and bleeds into unexplored black.
  Only K=1 puts `void` directly adjacent to the player-visible wall, so
  the autotile mask drops the bit and the outer edge renders cleanly.
  Interior wall thickness inside the cavern is unaffected (CA still
  produces natural variable thickness); K only governs the outer trim.
- [x] **`void` tile semantics.** `passable: false`, `transparent: false`
  (LOS-blocking; moot since unreachable but consistent), `tint: '#000'`,
  `darkTint: '#000'`, `glyph: ' '`, no `onAttemptEnter`, not in any
  autotile family, no sprite-pack entry. Renderer fallback draws black
  background with empty glyph. Cells stay `explored: false`; renderer
  skips them and the canvas clear color shows through. Distinct from
  `chasm` (fall semantics, non-black tint).
- [x] **Validation runs after trim.** Walkable-ratio thresholds reflect
  the trimmed playable area, not the noise grid.
- [x] **Volcanic ratio retune.** `minWalkableRatio: 0.45,
  maxWalkableRatio: 0.90` (was 0.25 / 0.65, calibrated to noise grid).
  Empirical; tune after first trimmed maps land.
- [x] **Minimum bbox guard.** Add `minBboxWidth` and `minBboxHeight` to
  `ValidationProfile`. Volcanic uses `minBboxWidth: 40, minBboxHeight:
  30`. Regen retries already cover transient failures.
- [x] **Per-theme opt-in.** `trim_to_floor` is an opt-in pipeline step.
  Volcanic adopts it now. Rooms-and-corridors themes don't include it
  (would be a no-op; skipping avoids the dilation BFS cost). Future
  CA-based biomes adopt as tuned.

## Files affected

### New files

- `src/content/tiles.ts` — *modified* to add `void` tile def (no new
  file).
- `src/map/generation/generators/trim-to-floor.ts` — new generator step
  implementation.
- `src/map/generation/generators/trim-to-floor.test.ts` — unit tests
  for dilation, bbox crop, void placement.

### Modified files

- `src/content/tiles.ts` — add `void` tile def (passable:false,
  transparent:false, glyph:' ', black tints).
- `src/map/generation/roles.ts` — add `Void` role.
- `src/map/generation/theme.ts` — add `Void` to `Theme.tileFor`; add
  `minBboxWidth` / `minBboxHeight` to `ValidationProfile`.
- `src/map/generation/validation.ts` — apply new bbox guards; defaults
  for new fields.
- `src/map/generation/generator-registry.ts` — register
  `trim_to_floor` step.
- `src/map/generation/orchestrator.ts` — return updated dimensions
  from `runPipeline` after trim (currently implicit via `tiles[][]`
  shape; verify spawn/stairs coords are recomputed).
- `src/map/generation/run-theme.ts` — propagate post-trim
  `width`/`height` in `RunThemeResult`.
- `src/map/generation/themes/volcanic.ts` — append `trim_to_floor`
  step; add `Void` tileFor entry; retune validation thresholds; add
  `minBboxWidth: 40, minBboxHeight: 30`.
- `src/game/game.ts` — `generateLevel()` (~line 411): use returned
  per-floor dims to construct `GameMap` instead of constants. May
  rename usage of `MAP_WIDTH`/`MAP_HEIGHT` to "requested noise grid"
  semantics or keep as-is if generator owns sizing.
- `src/rendering/sprite-resolver.ts` / `sprite-loader.ts` *(verify
  only, likely no change)* — confirm `void` tile yields a sprite key
  not in any autotile family. If `resolveTerrainSpriteKey` returns
  the tile id by default and no autotile config references `void`,
  no change needed.
- `src/rendering/tile-renderer.ts` *(verify only, likely no change)* —
  confirm fallback path renders unmapped sprite as black background.
  Existing fallback at `tile-renderer.ts:~155` draws `#000` bg + glyph;
  empty glyph yields blank black. Should already work.

### Tests

- `src/map/generation/generators/trim-to-floor.test.ts` — new.
- `src/map/generation/themes/volcanic.test.ts` *(if exists; otherwise
  cover via run-theme.test.ts)* — update for trimmed shape and new
  thresholds.
- `src/map/generation/run-theme.test.ts` — assert returned dims when
  trim step runs.
- `src/map/generation/validation.test.ts` *(if exists)* — cover new
  `minBboxWidth`/`minBboxHeight` rejection.
- Snapshot/fixture regeneration as needed.

### Docs

- `docs/technical/rendering.md` — document `void` tile semantics and
  the autotile null-neighbor contract that depends on it.
- `docs/plans/map-generation-overview.md` *(active plan, update in
  place)* — add `trim_to_floor` step description and dynamic dims
  note.
- `docs/plans/tile-terrain-evolution.md` *(active plan)* — note new
  `void` tile if relevant to the evolution roadmap.
- `docs/agent/README.md` — append void/trim invariants if they merit
  agent-facing reference.
- `docs/INDEX.md` — refresh if any doc files are added/renamed.
- `docs/plans/cavern-void-and-dynamic-bbox.md` → moved to
  `docs/plans/done/` in the final commit.

### Out-of-scope (referenced but not changed)

- `src/config/constants.ts` — `MAP_WIDTH`/`MAP_HEIGHT` stay as defaults.
  Full removal deferred to a follow-up.
- Other themes' pipeline files — only volcanic adopts `trim_to_floor`
  in this change.
- `src/persistence/save-load.ts` — already encodes per-floor
  width/height; no schema change.

## Subtasks

- [x] **Add `void` tile definition.** `src/content/tiles.ts` — new tile
  id `void`, `passable: false`, `transparent: false`, black tints, no
  glyph. Decide: does it belong to a special "void" autotile family or
  none? (Answer: none — it's a pure passive sentinel.)
- [x] **Add post-step generator `trim_to_floor`.** New file
  `src/map/generation/generators/trim-to-floor.ts`. Params:
  `{ ringThickness: number; voidTileRole?: string }`. Algorithm:
  1. Find floor cells (BFS from a known floor cell, or scan for role
     `Floor`).
  2. Compute K-step dilation set (8-connected BFS up to K layers).
  3. For every cell **not** in the dilation set, mark role `Void` (new
     role) — or directly write the tile id and skip role mapping.
  4. Compute bbox of `(floor ∪ ring)` and crop the grid in place,
     adjusting any role-grid metadata accordingly.
- [x] **Extend role system with `Void`.** `src/map/generation/roles.ts`
  + `src/map/generation/theme.ts` — add `Void` role and
  `Theme.tileFor.Void` mapping. Volcanic theme maps `Void` →
  new `void` tile id.
- [x] **Plumb dynamic dimensions back to the runner.** `runTheme` /
  `runPipeline` must return the **post-trim** dimensions. Update
  `RunThemeResult` to include `width`/`height` and update spawn/stairs
  coordinates to the cropped frame.
- [x] **Update `Game.generateLevel`.** `src/game/game.ts:411` — stop
  calling `generateDungeon(MAP_WIDTH, MAP_HEIGHT, …)` with constants;
  pass requested dims (or let theme decide) and accept the returned
  map dims for the new `GameMap`.
- [x] **Wire validation to run after trim** for trim-using themes; or
  make validation tolerant of the trimmed grid (it already derives dims
  from `tiles[][]`, so likely no change).
- [x] **Add `minBboxArea` validation field.** `theme.ts` +
  `validation.ts` — reject layouts whose trimmed bbox is too small.
- [x] **Volcanic theme update.** Append `{ step: 'trim_to_floor',
  params: { ringThickness: 1 } }` to volcanic pipeline. Add
  `Void` to `tileFor`. Retune validation: `minWalkableRatio: 0.45`,
  `maxWalkableRatio: 0.90`, `minBboxWidth: 40`, `minBboxHeight: 30`.
- [x] **Autotile sanity.** Verify that the loaded sprite source's
  `wall family` does NOT contain `void` and that the renderer's
  `getNeighbour` returns the void tile's sprite key (which is unique
  and out-of-family) so the mask drops the bit cleanly. Add a test:
  irregular cavern, assert no wall cell adjacent to void has a "fully
  surrounded" mask.
- [x] **Tests.**
  - `trim-to-floor.test.ts`: dilation correctness for K=1/2/3,
    bbox crop sizes, void cell placement on irregular shapes.
  - Update `volcanic` snapshot/run-theme test for trimmed shape.
  - Renderer test: void tile renders solid black, never autotiles
    against walls.
- [x] **Audit `MAP_WIDTH`/`MAP_HEIGHT` constants.** Most consumers
  already use `map.width`/`map.height`. Only `game.ts:411` is the
  hard call site. Consider redefining the constants as
  `DEFAULT_MAP_WIDTH`/`DEFAULT_MAP_HEIGHT` (used as the *requested*
  noise grid size for CA themes, before trimming). Leave for a
  follow-up if scope creeps.
- [x] **Docs.**
  - Update `docs/technical/` rendering / map-generation docs:
    document `void` tile and `trim_to_floor` step.
  - Update `docs/plans/map-generation-overview.md` and
    `docs/plans/tile-terrain-evolution.md` if relevant.
  - Refresh `docs/INDEX.md` if new doc entries land.
- [ ] **Peer review loop.** Use `runSubagent` reviewer on the full
  patch before commit; iterate to LGTM.
- [ ] **Final commit.** Move this plan file to
  `docs/plans/done/cavern-void-and-dynamic-bbox.md` in the same
  commit as the implementation. Stage move with `git add` then
  `git mv` (or `Move-Item` + `git add -A`).

## Out of scope (follow-ups)

- Removing `MAP_WIDTH`/`MAP_HEIGHT` constants entirely (rename to
  defaults; full removal can wait until per-theme dim configs land).
- Reusing the trim step for other biomes (cave, crypt, etc.) — opt-in
  per theme as those biomes are tuned.
- Aesthetic variants of `void` (e.g. animated heat-haze for volcanic);
  start with solid black.
- Scaling `K` with depth/dungeon level via the existing `scalable`
  param system — straightforward extension once base step lands.

## Risks

- **Snapshot/test churn.** Volcanic-using tests will need regenerated
  fixtures. Acceptable.
- **Edge case: cavern bbox larger than requested map.** Can't happen —
  trim only shrinks.
- **Edge case: floor component has 0 cells.** Already prevented by
  `removeDisconnectedPockets` + `minWalkableRatio` validation; trim
  step should defensively early-return.
- **Performance.** Dilation BFS is O(W·H·K). Negligible at typical
  sizes.
