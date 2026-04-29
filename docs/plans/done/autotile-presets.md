# Autotile Presets

Status: implemented (wang4 family) · Owner: Pierre · Last updated: 2026-04-29

Replace hand-authored 16-entry mask tables with a **preset-driven, symmetry-aware**
declaration where the author supplies the minimum set of unique tiles + their
canonical orientation and the loader expands them to a full mask table at load time.

**Initial scope (this plan):** `wang4`, `wang4-strip`, `wang4-9tile` (4-neighbor topology).
The `blob47` preset described in the *Preset catalog* sections below is **deferred** to
a future plan; its design is documented here for continuity but no implementation ships
in this change.

## Goals

- Make autotile authoring practical for both 4-neighbor (wang4) and 8-neighbor
  (blob47) topologies.
- Support multiple atlas layouts: contiguous rectangular regions (3×3, 7×7,
  1×16 strips, …) and scattered tiles with explicit per-role indices.
- Let the engine derive missing variants via rotation (and optionally flip)
  when the author declares one canonical orientation per role.
- Provide optional fallback rules so partial sets degrade gracefully instead
  of failing to render.
- Warn (not error) at pack load time when masks are uncovered, so authors
  who know their map generator never produces those masks aren't forced
  to declare fake fallbacks.

## Non-goals (deferred)

- **Wang corners / 2×2 sub-tile rendering** (true RPG Maker A2 minitile mode).
  Would require renderer to blit 4 quads per cell. Tracked separately if/when
  needed.
- **Full 8-bit Wang (256 masks).** Blob47 covers all real-world cases; no
  reason to expose 256.

The existing 16-entry `variants` form is **replaced**, not preserved — the
repo is pre-1.0 (prototype phase, see AGENTS.md), so existing packs will
be updated in-place when this lands.

## Mask conventions (reference)

Cardinals (existing wang4):

| Direction | Bit | Value |
|---|---|---|
| N | 0 | 1 |
| E | 1 | 2 |
| S | 2 | 4 |
| W | 3 | 8 |

Diagonals (new, blob47 only — bit only counted when both adjacent cardinals connect):

| Direction | Bit | Value |
|---|---|---|
| NE | 4 | 16 |
| SE | 5 | 32 |
| SW | 6 | 64 |
| NW | 7 | 128 |

Rotation convention: **clockwise**. 90° CW maps N→E→S→W→N for cardinals and
NE→SE→SW→NW→NE for diagonals.

## Schema shape

```jsonc
"autotile": {
  "preset": "wang4",                   // see preset catalog below

  "source": {
    "atlas": "stones",
    "layout": "contiguous",            // contiguous | scattered
    "origin": [0, 0],                  // [col, row] in tile units; contiguous only
    "shape":  [3, 3],                  // [rows, cols]; optional, preset default
    "order":  "rowMajor"               // rowMajor (default) | colMajor
  },

  "symmetry": {
    "rotate": true,                    // engine may rotate role tiles
    "flipX":  false,
    "flipY":  false
  },

  "tiles": {
    // Sparse map: role name → sprite source.
    // Required roles depend on preset + symmetry + fallbacks.
    "edge":      { "index": 208, "orient": "S"  },
    "corner":    { "index": 205, "orient": "SE" },
    "tjunction": { "index": 206, "orient": "missingW" },
    "pipeV":     { "index": 204, "orient": "NS" },
    "interior":  { "index": 207, "orient": "all4" }
    // 'isolated' omitted → see fallbacks
  },

  "fallbacks": {
    "isolated": "interior"             // role → role | "baseSprite" | "skip"
  },

  // Optional: explicit overrides win over preset/derivation.
  // Use for tiles that break symmetry (e.g. lit-from-above corners).
  "overrides": {
    "3":  { "type": "atlas", "atlas": "stones", "index": 211 }
  },

  // Optional: connection mode (existing behavior, unchanged).
  "mode":   "sameSprite",              // sameSprite (default) | family
  "family": null
}
```

### Field semantics

- **`preset`** selects topology + role vocabulary + default shape +
  role→mask mapping rules. Engine code owns the mapping; pack files only
  reference roles by name.
- **`source.layout`**:
  - `contiguous`: tiles laid out in a rectangular sub-region of the atlas.
    Loader reads `shape[rows] × shape[cols]` cells starting at `origin`,
    in `order`.
  - `scattered`: ignore `origin`/`shape`/`order`; require explicit per-role
    `index` in `tiles`.
- **`source.shape`**: optional override of preset's default shape. Allows
  same preset to handle different atlas packings (e.g. blob47 in 7×7 vs
  6×8 layouts).
- **`symmetry`**: opt-in derivation. With `rotate: true`, providing one
  edge/corner/T tile is enough; engine generates the other 3 rotations.
  With `flipX/flipY: true`, additional reductions possible (rare for
  terrain).
- **`tiles[role].orient`**: canonical orientation of the painted tile.
  Required when symmetry derivation is active. Domain depends on role
  (see preset catalog).
- **`fallbacks`**: optional. When a role is missing, route to another role
  or render strategy:
  - `"<roleName>"` — reuse another role's tile (with appropriate rotation).
  - `"baseSprite"` — fall back to the non-autotile base sprite key.
  - `"skip"` — render nothing for that mask (use only when the author is
    certain the mask will never occur in generated maps).

  Uncovered masks without a fallback do **not** fail load; they emit a
  warning listing the uncovered masks. At render time, an unexpected
  uncovered mask logs once and falls back to `baseSprite`.
- **`overrides`**: explicit mask → sprite mapping. Wins over preset
  derivation. Use for asymmetric art that breaks rotation.

## Preset catalog

### `wang4`

4-neighbor topology. 16 masks total.

- **Default shape:** none (always scattered or strip).
- **Recommended layouts:** `wang4-strip` for 1×16 contiguous, otherwise scattered.
- **Symmetry:** rotate strongly recommended (cuts roles from 16 to 6).

#### Roles

| Role | Orient domain | Default orient | Mask(s) covered with rotate | Required? |
|---|---|---|---|---|
| `isolated` | `iso` | `iso` | 0 | optional (fallback recommended) |
| `edge` | `N`, `E`, `S`, `W` | `S` | 4 → 8, 1, 2 | yes |
| `corner` | `NE`, `SE`, `SW`, `NW` | `SE` | 6 → 12, 9, 3 | yes |
| `tjunction` | `missingN`, `missingE`, `missingS`, `missingW` | `missingW` | 7 → 14, 13, 11 | yes |
| `pipeV` | `NS` | `NS` | 5 → 10 (with rotate) | yes |
| `pipeH` | `EW` | `EW` | 10 (alone if rotate=false) | optional if rotate |
| `interior` | `all4` | `all4` | 15 | yes |

Without `rotate`, all 16 single-mask roles are required: `n`, `e`, `s`, `w`,
`ne`, `se`, `sw`, `nw`, `missingN`, `missingE`, `missingS`, `missingW`,
`pipeV`, `pipeH`, `isolated`, `interior`.

#### Role provision

With `rotate: true`, a typical complete set is: `edge`, `corner`,
`tjunction`, `pipeV`, `interior`, `isolated`. `pipeH` is derived from
`pipeV` rotated 90°.

With `rotate: false`, the author provides whichever of the 16 single-mask
roles they have (`n`, `e`, `s`, `w`, `ne`, `se`, `sw`, `nw`, `missingN`,
`missingE`, `missingS`, `missingW`, `pipeV`, `pipeH`, `isolated`,
`interior`).

Uncovered masks emit a load-time warning. The author can silence the
warning per mask by declaring a `fallbacks` entry, or accept that the
renderer will use `baseSprite` if such a mask ever appears.

#### Rotation derivation (rotate=true)

| Source role | Source orient | 90° CW | 180° | 270° CW |
|---|---|---|---|---|
| `edge` | `S` (mask 4) | `W` (mask 8) | `N` (mask 1) | `E` (mask 2) |
| `corner` | `SE` (mask 6) | `SW` (mask 12) | `NW` (mask 9) | `NE` (mask 3) |
| `tjunction` | `missingW` (mask 7) | `missingN` (mask 14) | `missingE` (mask 13) | `missingS` (mask 11) |
| `pipeV` | `NS` (mask 5) | `EW` (mask 10) | `NS` (mask 5) | `EW` (mask 10) |

### `wang4-strip`

Same topology as `wang4`, but contiguous layout: tiles read in a 1×16 strip.

- **Default shape:** `[1, 16]`.
- **Layout:** `contiguous`.
- **Reading order:** mask 0, 1, 2, …, 15.
- **Symmetry:** typically off (author paints all 16); turning on lets
  loader skip cells that match a derivable role.

When `symmetry.rotate` is on, the loader still reads 16 cells but uses any
duplicates as overrides. Useful for sheets that ship complete but have
asymmetric art for some masks.

### `wang4-9tile`

4-neighbor topology in a 3×3 grid. **Covers 9 of 16 masks only.** The other
7 masks (isolated, both pipes, all 4 T-junctions) require fallbacks or a
map structure that guarantees they never appear.

- **Default shape:** `[3, 3]`.
- **Layout:** `contiguous`.
- **Symmetry:** locked off (cell positions are fixed).

#### Cell → role mapping (rowMajor)

| Cell | Role | Mask |
|---|---|---|
| (0, 0) | NW outer corner | 9 |
| (0, 1) | N edge | 1 |
| (0, 2) | NE outer corner | 3 |
| (1, 0) | W edge | 8 |
| (1, 1) | interior | 15 |
| (1, 2) | E edge | 2 |
| (2, 0) | SW outer corner | 12 |
| (2, 1) | S edge | 4 |
| (2, 2) | SE outer corner | 6 |

#### Uncovered masks

This preset leaves masks 0, 5, 7, 10, 11, 13, 14 uncovered. Two valid
workflows:

1. **Trust the map generator.** Best used when terrain regions are
   guaranteed at least 2 cells wide in both dimensions (no isolated
   cells, no 1-wide pipes). The load-time warning lists the uncovered
   masks; the author confirms by accepting the warning. Runtime never
   sees those masks, no fallback needed.

2. **Declare fallbacks** when the generator may produce them:

   ```jsonc
   "fallbacks": {
     "isolated":  "baseSprite",
     "pipeV":     "interior",
     "pipeH":     "interior",
     "tjunction": "interior"      // covers all 4 T-junction masks
   }
   ```

### `blob47`

8-neighbor topology with diagonal-aware reduction. 47 distinct masks total.
A diagonal neighbor only contributes to the mask when **both adjacent
cardinals also connect**.

- **Default shape:** `[7, 7]` (49 cells, 2 unused).
- **Alternative shapes:** `[6, 8]` (48 cells, 1 unused), `[8, 6]`, scattered.
- **Symmetry:** rotate strongly recommended (cuts roles from 47 to 13).

#### Roles (rotate=true, 13 unique)

| Role | Orient domain | Default orient | Cardinal pattern | Diagonal pattern | Notes |
|---|---|---|---|---|---|
| `isolated` | `iso` | `iso` | none | n/a | mask 0 |
| `endcap` | `N`, `E`, `S`, `W` | `N` | one cardinal | n/a | masks 1, 2, 4, 8 |
| `pipe` | `NS`, `EW` | `NS` | two opposite | n/a | masks 5, 10 |
| `corner-noDiag` | `NE`, `SE`, `SW`, `NW` | `SE` | two adjacent | diagonal absent | masks 6, 12, 9, 3 |
| `corner-withDiag` | `NE`, `SE`, `SW`, `NW` | `SE` | two adjacent | diagonal present | adds diag bit |
| `tjunction-0diag` | `missingN/E/S/W` | `missingW` | three cardinals | both diags absent | masks 7, 14, 13, 11 |
| `tjunction-1diagL` | `missingN/E/S/W` | `missingW` | three cardinals | left diag only | (relative to missing side) |
| `tjunction-1diagR` | `missingN/E/S/W` | `missingW` | three cardinals | right diag only | |
| `tjunction-2diag` | `missingN/E/S/W` | `missingW` | three cardinals | both diags present | |
| `interior-0diag` | `iso` | `iso` | all four | no diags | mask 15 |
| `interior-1diag` | `NE`, `SE`, `SW`, `NW` | `NE` | all four | one diag present | |
| `interior-2diagAdj` | `NE+SE`, `SE+SW`, `SW+NW`, `NW+NE` | `NE+SE` | all four | two adjacent diags | |
| `interior-2diagOpp` | `NE+SW`, `SE+NW` | `NE+SW` | all four | two opposite diags | |
| `interior-3diag` | `missingNE/SE/SW/NW` | `missingNW` | all four | three diags present | |
| `interior-4diag` | `all` | `all` | all four | all diags | full fill |

Counts: 1 + 1×4 + 1×2 + 1×4 + 1×4 + 1×4 + 1×4 + 1×4 + 1×4 + 1 + 1×4 + 1×4
- 1×2 + 1×4 + 1 = **47**. Unique under rotation: 1 + 1 + 1 + 1 + 1 + 1 + 1
- 1 + 1 + 1 + 1 + 1 + 1 + 1 + 1 = **15** (some collapse further; ~13
in practice depending on how the engine handles axis-symmetric variants).

#### Layout cell → role mapping

Pack-format-specific. The engine will ship one mapping per known layout
(`blob47-7x7-godot`, `blob47-7x7-rpgmaker`, `blob47-6x8-tiled`, …) and the
preset name selects which. For unknown layouts, use scattered with explicit
per-role indices.

#### Partial blob47 sets (your case)

When the author has only some blob47 tiles (e.g. wang4 cardinals + a few
diagonal-aware tiles), declare the preset as `blob47` with **scattered
layout** and provide only the roles that exist. Use `fallbacks` to route
missing diagonal-aware roles to their wang4 equivalent:

```jsonc
"fallbacks": {
  "corner-withDiag":      "corner-noDiag",
  "tjunction-1diagL":     "tjunction-0diag",
  "tjunction-1diagR":     "tjunction-0diag",
  "tjunction-2diag":      "tjunction-0diag",
  "interior-1diag":       "interior-0diag",
  "interior-2diagAdj":    "interior-0diag",
  "interior-2diagOpp":    "interior-0diag",
  "interior-3diag":       "interior-0diag"
  // interior-4diag explicitly provided (sprite 253)
}
```

This degrades blob47 to wang4 visually for cases the author hasn't painted,
while using the diagonal-aware tiles where they exist.

## Validation rules

At pack load time, for each `autotile` block:

Errors (load fails):

1. **Preset known.** `preset` must be a registered preset name.
2. **Source consistency.**
   - `contiguous` → `origin` required. `shape` defaults from preset.
   - `scattered` → `tiles[role].index` required for every provided role.
3. **Orient validity.** `tiles[role].orient` must be in the role's domain.
4. **Symmetry compatibility.** If `rotate: true`, role's orient must
   permit rotation derivation (e.g. `pipeV.orient` must be `NS`, not
   `EW`).
5. **Conflict.** A mask covered twice by non-equivalent sources (two
   different roles or override + role) is an error.
6. **Fallback chains terminate.** No cycles; chain ends in a real tile,
   `baseSprite`, or `skip`.
7. **Family/refs.** Existing rules unchanged: `family` references must
   exist; transform refs must point to non-autotile, non-ref sprites.

Warnings (load succeeds):

1. **Uncovered masks.** Lists masks with no coverage from roles,
   overrides, or fallbacks. Author may suppress with explicit fallbacks
   or accept that the renderer will substitute `baseSprite` if such a
   mask ever appears.

Messages include the autotile sprite key and the offending role/mask.

## Open questions

- Should `fallbacks` support per-mask overrides in addition to per-role?
  (Probably yes, for fine-grained control.)
- Naming: `wang4-9tile` vs `wang4-3x3` vs `9tile`. Prefer the topology +
  shape combo (`wang4-9tile`) for clarity.
- Blob47 layout variants — how many do we ship as built-in vs require
  scattered + explicit indices? Start with one canonical layout
  (`blob47-7x7`) and add more as needed.
- Should `flipX`/`flipY` derivation cover any blob47 cases that rotation
  alone doesn't? (Some interior-2diagAdj cases are mirror-symmetric,
  not rotation-symmetric, of each other.)

## Subtasks

- [x] Land schema discriminator: `oneOf` over `preset` values in
      `public/sprite-pack.schema.json`. The 16-entry `variants` form is
      removed.
- [x] Implement preset registry in engine code with role definitions,
      default shape, mask mapping, and rotation tables.
- [x] Implement `wang4` preset (rotate + non-rotate paths).
- [x] Implement `wang4-strip` preset (contiguous layout reader).
- [x] Implement `wang4-9tile` preset.
- [ ] Implement `blob47` mask computation (diagonal-only-when-both-cardinals
      rule). New `computeBlob47Mask(neighbors)` helper. _(deferred — out of
      initial scope; `wang4` family covers current pack needs.)_
- [ ] Implement `blob47` preset with role catalog + scattered layout
      support. Defer contiguous layout mappings to a follow-up task.
      _(deferred together with the mask computation above.)_
- [x] Implement fallback resolution (role → role → baseSprite → skip).
- [x] Implement overrides layer (explicit mask → sprite, wins over
      derivation).
- [x] Implement uncovered-mask runtime fallback to `baseSprite` with
      one-time warning per mask. _(load-time warning; runtime falls back
      to base sprite via existing autotile-resolver path.)_
- [x] Validation: orient domain check, symmetry compatibility,
      conflict/cycle detection, uncovered-mask warning.
- [x] Unit tests: per preset, verify each role expands to the expected
      mask coverage. Verify fallback chains. Verify rotation tables.
- [x] Update `src/test/fixtures/autotile-pack.json` to use a preset.
- [x] Update `public/sprite-pack.json` (dungeon walls) to use a preset.
- [x] Update `docs/guides/sprite-pack-authoring.md`: replace the 16-mask
      authoring section with preset documentation; add a "choosing a
      preset" decision table.

## Out of scope (future plans)

- **Wang corners / 2×2 minitile rendering** — gives 8-neighbor blending
  from a 9-tile sheet. Renderer change required (4 quads per cell).
- **Animated autotiles** — variant cycling per role over time.
- **Multi-layer autotile** — separate base + overlay (e.g. cliff edges
  drawn on top of grass autotile).
