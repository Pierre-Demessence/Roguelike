# Plan: Map-Gen Layers 1-4 — Follow-up Cleanup

Close the gaps identified in the post-merge review of
[layer1-sprite-pack-autotile](done/layer1-sprite-pack-autotile.md),
[layer2-tile-registry](done/layer2-tile-registry.md),
[layer3-role-pipeline](done/layer3-role-pipeline.md), and
[layer4-theme-system](done/layer4-theme-system.md).

The four layers are functionally complete and integrated. This plan
addresses leftover orphaned code and missing test coverage that the
original plans claimed but did not deliver.

## Scope

In scope:

- Delete the orphaned `ConnectorsGenerator` (Layer 3 stub that Layer 4
  Phase 5 was supposed to remove when validation moved post-theme).
- Add the 4 missing test files claimed by the original plans.
- Decide and document the default theme used by `generateDungeon`.

Out of scope:

- Any new generators, themes, tiles, or behaviour changes.
- Refactoring `resolveTile` into a separate `binding.ts` module
  (acceptable deviation, no value in moving now).
- Population (Layer 5) work.

## Tasks

### Phase 1 — Delete orphaned connectors generator

- [x] Delete `src/map/generation/generators/connectors.ts`.
- [x] Delete `src/map/generation/generators/connectors.test.ts` if it
      exists.
- [x] Remove the import + `registerGenerator('connectors', ...)` call
      from `src/map/generation/generators/index.ts`.
- [x] Verify no theme pipeline references `'connectors'` as a step id.
- [x] Run the full test suite; confirm no regression.

### Phase 2 — Layer 1 missing test

- [x] Create `src/rendering/tile-renderer.test.ts` covering autotile
      integration:
  - 3×3 wall block: centre cell picks the all-neighbours-connected
    variant.
  - Isolated wall: picks the no-neighbours variant.
  - Out-of-bounds neighbour treated as disconnected.
  - Transform ref (rotated/flipped variant) renders with the expected
    transform applied.
  - ASCII renderer never invokes the autotile resolver (spy/stub).

### Phase 3 — Layer 3 missing tests

- [x] Create `src/map/generation/generators/rooms-corridors.test.ts`:
  - Deterministic output for a fixed seed.
  - Produces only `Wall` and `Floor` roles.
  - Rooms are connected (smoke check via flood-fill from any floor
    cell).
- [x] Create `src/map/generation/generators/place-stairs.test.ts`:
  - Places exactly one `StairsDown` cell.
  - Placement falls on a `Floor` cell.
  - Errors when no `Floor` exists.

### Phase 4 — Layer 4 missing tests

- [x] Create `src/map/generation/run-theme.test.ts`:
  - Same `(worldSeed, depth)` produces byte-equal `tiles` output.
  - Theme that always fails validation exhausts the retry budget and
    returns a clear error.
  - Theme that fails the first N attempts then passes succeeds at
    attempt N+1.
  - Unknown theme id throws.
- [x] Create `src/map/generation/theme-registry.test.ts`:
  - `registerTheme` then `getTheme` returns the registered theme.
  - Duplicate `registerTheme` throws.
  - `getTheme` on unknown id throws.

### Phase 5 — Default theme decision

- [x] Decide whether `generateDungeon` should default to
      `'stone-dungeon'` (L3/L4 baseline parity) or `'volcanic'`
      (current showcase).
- [x] Either:
  - Switch the default to `'stone-dungeon'` and accept volcanic via
    a parameter / dev flag, OR
  - Keep `'volcanic'` and add a one-line code comment explaining the
    choice, plus a note in `docs/agent/README.md` so the deviation
    from the plan baseline is discoverable.

### Phase 6 — Wrap-up

- [x] Tick all checklist boxes above as each subtask completes.
- [x] Run full test + lint + typecheck.
- [x] Move this plan to `docs/plans/done/` in the same commit as the
      final change (per AGENTS.md).
