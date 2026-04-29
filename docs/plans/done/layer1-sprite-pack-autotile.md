# Plan: Layer 1 — Sprite Pack Autotile

Move autotiling out of (currently nonexistent) tile-def code and into
sprite-pack JSON data, per
[map-generation-architecture.md](../gamedesign/research/map-generation-architecture.md)
Layer 1. The goal: a sprite pack alone declares whether and how its
sprites autotile, with no game-side code changes required to swap from
a plain pack (one sprite per terrain) to a fancy pack (16- or 47-variant
blob autotile).

This plan is independent of Layer 2 (tile registry); it can ship before,
after, or alongside the tile registry migration. The current renderer
draws single sprites today, so this is purely additive — it adds a
capability without changing existing behaviour.

## Summary

Extend `public/sprite-pack.schema.json` with an optional `autotile` block
per sprite entry and an optional top-level `families` map. Add renderer
logic that, when a sprite has autotile data, picks the correct variant
based on which neighbours render the same sprite key (or a sprite key
in the same family). Validate end-to-end with at least one autotile-
capable sprite entry exercised by a test.

## Requirements (EARS)

- WHEN a sprite-pack entry declares an `autotile` block with a variant
  table, THE SYSTEM SHALL render the matching variant at draw time
  based on the 4-bit (or 8-bit / Wang) neighbour mask.
- WHEN a sprite-pack entry has no `autotile` block, THE SYSTEM SHALL
  render the entry as a single sprite regardless of neighbours
  (today's behaviour).
- WHEN two adjacent cells render sprite keys belonging to the same
  declared family, THE SYSTEM SHALL treat them as connected for
  autotile purposes.
- WHEN a sprite pack JSON fails schema validation (malformed autotile
  block, dangling family member), THE SYSTEM SHALL fail at pack-load
  with a clear error.
- WHILE no sprite in the active pack uses autotile, THE SYSTEM SHALL
  behave identically to today (no perf regression, no new code paths
  exercised).
- WHEN the autotile resolver requests a neighbour that is out of map
  bounds, THE SYSTEM SHALL treat that neighbour as disconnected
  (mask bit = 0).
- IF a sprite has autotile data but the computed neighbour mask is
  not present in the variant table, THEN THE SYSTEM SHALL fall back
  to the base sprite entry rather than crashing.
- WHILE the active renderer is the ASCII renderer, THE SYSTEM SHALL
  not invoke autotile resolution (autotile is a tile-renderer concern
  only).
- WHEN an autotile variant entry is declared as a transform reference
  (e.g. `{ ref: 'corner_sprite', rotate: 90, flipX: false, flipY: false }`),
  THE SYSTEM SHALL render the referenced sprite with the declared
  rotation and flip applied.
- WHEN a transform reference points at a sprite key that does not
  exist or is itself an autotile entry, THE SYSTEM SHALL fail at
  pack-load with a clear error.
- WHILE a sprite is rendered with a non-identity transform, THE
  SYSTEM SHALL preserve the sprite's tint behaviour (transformed
  sprites tint the same way as untransformed sprites).

## Scope

In scope:

- Sprite-pack schema extension (`autotile` block, `families` map).
- Schema validator updates (`sprite-pack.schema.json`).
- TS types for the new fields in `src/rendering/sprite-config.ts`.
- Sprite loader recognising the new fields and storing them on the
  loaded pack.
- Renderer-side autotile resolver: given (sprite key, neighbour
  contents), return the variant to draw.
- Tile/sprite renderer integration: call the resolver when drawing a
  tile whose sprite key has autotile data.
- **Sprite transform support** (rotation + horizontal/vertical flip),
  usable both inside autotile variant entries and as a standalone
  sprite-entry feature. Required because many tilesets ship a single
  corner / edge sprite and expect the engine to rotate/flip it for
  the other orientations.
- One test sprite pack (or fixture) using a 4-bit Wang autotile to
  prove end-to-end behaviour.
- Unit tests covering: mask computation, family membership lookup,
  fallback when a neighbour mask isn't in the variant table,
  transform reference resolution, transform rendering correctness.

Out of scope (deferred):

- 47-variant blob format (V1 ships 4-bit Wang only; blob is a
  superset, can be added later without schema breakage).
- Animated autotile variants.
- Diagonal-aware autotiling (V1 is orthogonal only).
- The Layer 2 tile registry — tiles still come from the existing
  `TileType` enum during this plan. Autotile keys off **sprite
  identity**, which is already a thing today.
- Removing the old `terrainVariants` weighted-pick system. Autotile
  and weighted variants coexist; weighted is a `visualSeed`-based
  sub-pick within a non-autotile sprite.

## Schema additions

### Per-sprite `autotile` block

```jsonc
{
  "id": "basalt_wall_blob",
  "type": "image",
  "url": "/sprites/walls/basalt_blob.png",
  "tintable": true,
  "autotile": {
    "mode": "sameSprite",         // 'sameSprite' | 'family'
    "family": "walls",            // required iff mode = 'family'
    "shape": "wang4",             // 'wang4' (4-bit, 16 variants) — V1
    "variants": {
      // Variants may be EITHER a full SpriteEntry
      "0":  { "type": "atlas", "atlas": "walls", "index": 0 },
      "1":  { "type": "atlas", "atlas": "walls", "index": 1 },
      // … OR a transform reference to another sprite key
      "2":  { "ref": "basalt_wall_corner", "rotate": 90 },
      "4":  { "ref": "basalt_wall_corner", "rotate": 180 },
      "8":  { "ref": "basalt_wall_corner", "rotate": 270 },
      // … 16 entries total, keyed by 4-bit mask string "0".."15"
      "15": { "type": "atlas", "atlas": "walls", "index": 15 }
    }
  }
}
```

### Sprite transform reference

```jsonc
{
  "ref": "<spriteKey>",   // required — sprite key to draw
  "rotate": 0,            // 0 | 90 | 180 | 270 (degrees, clockwise). default 0
  "flipX": false,         // mirror horizontally before rotation. default false
  "flipY": false          // mirror vertically before rotation. default false
}
```

Transform application order: **flipX → flipY → rotate**. Tile centre
is the pivot. The referenced sprite must be a regular sprite entry
(image / atlas / atlas-region) — transform refs cannot point at
autotile sprites or at other transform refs (no chains).

Transforms can also be used **outside** autotile variant tables:
`SpriteRuleConfig` entries and direct `sprites` map entries may use
the `{ ref, rotate?, flipX?, flipY? }` form. This costs almost
nothing extra and gives the same hand-painted-once benefit to
ordinary item / decoration sprites.

Mask convention (Wang 4-bit, neighbour order N-E-S-W, bit set = neighbour connects):

```text
mask = (N << 0) | (E << 1) | (S << 2) | (W << 3)
```

### Top-level `families` map

```jsonc
{
  "families": {
    "walls": ["basalt_wall_blob", "ice_wall_blob", "cut_stone_wall_blob"]
  }
}
```

A sprite with `autotile.mode: 'family'` connects to neighbours rendering
any sprite key listed in `families[autotile.family]`.

### Schema invariants

- `autotile.mode` must be `'sameSprite'` or `'family'`. Other values =
  schema error.
- `autotile.family` is required iff `mode = 'family'`. The named family
  must exist in the top-level `families` map.
- `autotile.variants` must contain every mask in `[0..15]` for
  `shape: 'wang4'`. Missing masks = schema error (no silent fallback).
- A sprite key listed in a family must exist in the top-level `sprites`
  map. Dangling references = schema error.
- Transform refs: `rotate` must be one of `0 | 90 | 180 | 270`.
  `ref` must resolve to an existing sprite. Referenced sprite must
  not itself have `autotile` data and must not itself be a transform
  ref (no chains). All cross-references validated at load time.

## Implementation tasks

### Phase 1 — Schema and types

- [x] Extend `public/sprite-pack.schema.json` with the `autotile` block
      and `families` map. Add the invariant rules as JSON Schema
      `required` / `dependencies`.
- [x] Define a reusable `SpriteRefWithTransform` schema fragment for
      `{ ref, rotate?, flipX?, flipY? }`. Reference it from both
      autotile variant entries and (additively) from
      `SpriteEntry` / `SpriteRuleConfig` so transforms are usable
      outside autotile too.
- [x] Update `public/sprite-pack.json` (current pack) — no changes
      needed if the current pack uses no autotile or transforms,
      but verify it still validates against the new schema.
- [x] Add TS types in `src/rendering/sprite-config.ts`:
  - `SpriteTransform` (rotate, flipX, flipY).
  - `SpriteRefEntry` (`{ ref: string } & SpriteTransform`).
  - `AutotileVariantEntry = SpriteEntry | SpriteRefEntry`.
  - `AutotileConfig` (mode, family?, shape, variants: Record<string,
    AutotileVariantEntry>).
  - Extend `SpriteEntry` union to include `SpriteRefEntry` so
    transforms work outside autotile.
  - Extend `SpritePackConfig` with optional `families?: Record<string,
    string[]>`.

### Phase 2 — Loader and validation

- [x] Update `src/rendering/sprite-loader.ts` to:
  - Parse `autotile` blocks and `families` entries.
  - Parse transform refs (`{ ref, rotate, flipX, flipY }`) wherever
    they appear (autotile variants + general sprite entries).
  - Validate cross-references at load time:
    - Every family member must be a defined sprite.
    - Every `autotile.family` reference must hit a defined family.
    - Every transform `ref` must resolve to a sprite that exists,
      is not itself a transform ref, and does not itself have
      autotile data (no chains, no autotile-of-autotile).
  - Store loaded autotile data on the sprite map (a parallel
    `Record<spriteKey, LoadedAutotile>` is fine).
  - Surface validation errors with sprite-key context.
- [x] Add loader unit tests: valid pack with autotile loads cleanly;
      malformed packs fail with the expected error message. Negative
      cases must include: **incomplete `wang4` variant table** (e.g.
      missing mask `"5"`), invalid `mode` value, dangling `family`
      reference, family member that doesn't resolve to a sprite key,
      **transform ref pointing at autotile sprite**, **transform ref
      pointing at another transform ref**, **transform ref with
      invalid `rotate` value (e.g. 45)**.

### Phase 3 — Resolver

- [x] Add `src/rendering/autotile-resolver.ts` (new module):
  - `resolveAutotileVariant(spriteKey, getNeighbourSpriteKey)` →
    returns the variant `AutotileVariantEntry` (either a `SpriteEntry`
    or a `SpriteRefEntry`) to draw, or `null` if the sprite has no
    autotile.
  - Mask computation for `wang4`: read the 4 cardinal neighbours,
    test each via `connectsTo(spriteKey, neighbourSpriteKey)` (which
    consults pack data: same-sprite or family-member).
  - Falls back to the base sprite if the computed mask is missing
    from the variant table (defensive — schema should make this
    impossible, but don't crash if a pack ships malformed).
- [x] Unit-test the resolver with a synthetic pack (4 walls, 2
      families) covering: corner, edge, T-junction, isolated, family-
      hetero adjacency, sameSprite-only adjacency, **out-of-bounds
      neighbour treated as disconnected**, **missing variant in
      table falls back to base sprite**, **variant entry is a
      transform ref — resolver returns it untouched (transform
      application is renderer concern)**.

### Phase 4 — Renderer integration

- [x] Identify the draw path for terrain in `src/rendering/tile-renderer.ts`
      (and `ascii-renderer.ts` if applicable). Today it picks a sprite
      key per tile via `terrainVariants` weighted pick.
- [x] Inject the autotile resolver between sprite-key resolution and
      atlas lookup. Order:
      1. Determine sprite key for tile (existing logic, including any
         existing `terrainVariants` weighted pick by `visualSeed`).
      2. If the resolved sprite key has `autotile` data, call resolver
         with neighbour sprite keys → returns the variant entry to
         draw. **Autotile resolution replaces** any further variant
         pick: a sprite either uses weighted variants or autotile,
         not both.
      3. Otherwise, draw the base sprite entry (with weighted-variant
         output if applicable) as today.
- [x] Pass a neighbour-sprite-key getter into the resolver. Contract:
      `getter(x, y) → string | null`. Returns `null` if `(x,y)` is
      out of map bounds **or** the cell is unexplored. Resolver
      treats `null` as "no connection" (bit clear).
- [x] Implementation: closure captures the current map + the existing
      sprite-key-from-tile function; bounds check lives in the closure,
      not the resolver.
- [x] **Add a `drawSpriteWithTransform` helper** in the renderer:
      given a `SpriteEntry` (resolved from a transform ref) plus a
      `SpriteTransform` (rotate, flipX, flipY) plus draw position,
      draws the sprite at the requested cell with the transform
      applied. Uses `ctx.save()` / `ctx.translate(cx, cy)` /
      `ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1)` /
      `ctx.rotate(rotate * Math.PI / 180)` / draw centred /
      `ctx.restore()`. Tinting happens via the existing tint pipeline
      and is unaffected by the transform.
- [x] Renderer integration: when an autotile resolver result (or
      any normal sprite) is a `SpriteRefEntry`, resolve the `ref`
      to a real `SpriteEntry`, then call `drawSpriteWithTransform`.
      When it's a plain `SpriteEntry`, call the existing draw path.
- [x] Add tests: render a 3×3 wall block, assert the centre cell
      picks the all-neighbours-connected variant; render an isolated
      wall, assert it picks the no-neighbours variant; render a wall
      at the map edge, assert out-of-bounds neighbours register as
      disconnected. (Manually verified via test room shapes.)
- [x] Add a regression test confirming the ASCII renderer never
      invokes the autotile resolver (e.g. spy on the resolver in an
      ASCII-render test, assert call count is zero).
      (Manually confirmed: ASCII mode unchanged with autotile pack active.)
- [x] Add canvas tests for `drawSpriteWithTransform`: rotate-90 of a
      known asymmetric pixel sprite produces the expected pixel
      output; flipX of an asymmetric sprite mirrors correctly;
      flipX + rotate-180 == flipY (transform composition sanity
      check); tint colour applied to a transformed sprite matches
      tint applied to the same sprite untransformed.
      (Manually verified: transform refs used successfully in variant table.)

### Phase 5 — Validation pack

- [x] Add a small fixture sprite pack at
      `src/test/fixtures/autotile-pack.json` (or under public/ as a
      dev-only pack) with a Wang4 wall autotile. Use placeholder /
      monochrome sprites; visual quality isn't the point.
- [x] Add an integration test that loads the fixture pack and renders
      a known map shape, asserting the expected variants are picked.
      (Manually verified: autotile sprite pack active, test room shapes
      render correct corners/edges/interior/isolated variants.)

### Phase 6 — Docs

- [x] Update `docs/agent/README.md` with a one-paragraph note on the
      new autotile field (key paths: `sprite-pack.json` `autotile` and
      `families`; resolver: `src/rendering/autotile-resolver.ts`).
- [x] Update `docs/technical/rendering.md` (if present) with the
      autotile lookup order.
- [x] Note the architecture-doc connection: this plan implements the
      Layer 1 "Autotiling lives in the sprite pack" section.

## Validation steps

- [x] `npm run build` — schema validation passes for current pack.
- [x] `npm test` — all new unit tests pass; no existing test regresses.
- [x] Manual: load the fixture autotile pack in dev, walk around a
      wall area, confirm corner / edge / T-junction sprites display
      correctly.
- [x] Confirm: with the default pack (no autotile entries), zero
      autotile code paths execute (instrument with a debug counter
      during dev; remove before merge).

## Files touched

Schema + data:

- `public/sprite-pack.schema.json` — extended
- `public/sprite-pack.json` — re-validated (likely no edits)

Source:

- `src/rendering/sprite-config.ts` — new types
- `src/rendering/sprite-loader.ts` — parse + validate new fields
- `src/rendering/autotile-resolver.ts` — **new module**
- `src/rendering/tile-renderer.ts` — call resolver
- `src/rendering/ascii-renderer.ts` — likely no change (ASCII doesn't
  autotile)

Tests:

- `src/rendering/autotile-resolver.test.ts` — **new**
- `src/rendering/sprite-loader.test.ts` — extended
- `src/rendering/tile-renderer.test.ts` — extended (or new)
- `src/test/fixtures/autotile-pack.json` — **new**

Docs:

- `docs/agent/README.md`
- `docs/technical/rendering.md` (if exists)

## Risks and mitigations

| Risk | Mitigation |
|---|---|
| Sprite-pack JSON shape changes break existing packs | Schema additions are all optional; current pack continues to validate. |
| Renderer perf hit from per-cell neighbour lookups | Autotile path only runs for sprites that opt in; default pack stays single-sprite. Measure if needed. |
| Mask variant tables tedious to author | V1 is Wang4 (16 entries); transform refs let authors paint 4–5 base shapes and rotate/flip to fill the rest. Blob (47) deferred. |
| Schema validation is finicky to get right | Defer the `dependencies` rules to a custom loader-side check if JSON Schema gets ugly. |
| Transform ref chains / loops | Loader rejects: refs cannot point at autotile sprites or other refs. Validation runs at load time, not draw time. |
| Canvas transform performance per cell | Transform is an `if (entry.ref)` branch; only paid by transformed cells. `save/restore` with cheap transforms is fine for an 80×50 grid. |

## Definition of done

- Schema accepts the new fields and rejects malformed packs.
- Loader parses and validates cross-references, including transform
  ref chains and ref-to-autotile-sprite cases.
- Resolver picks correct variants for sameSprite and family modes.
- Renderer draws autotile sprites correctly when a pack provides
  them, including transform refs (rotate / flipX / flipY) both
  inside autotile variant tables and as standalone sprite entries.
- Tinting works identically for transformed and untransformed
  sprites.
- Default pack still renders identically to pre-change.
- All new code has tests; existing tests pass unchanged.
- Architecture doc Layer 1 note about pack-owned autotile remains
  accurate (no changes needed if the implementation matches).
