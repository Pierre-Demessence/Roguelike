# Autotile blob47 (8-neighbor) — partial sheet

Status: **planning** (no code yet).
Depends on: `feat(rendering): preset-driven autotile authoring` (wang4 family,
already shipped as `f1c589d`).

## Why

`liquid_wave` (water/lava) currently uses `wang4` topology, so a fully-surrounded
liquid tile gets mask `15` (NESW) and renders as the **cross** sprite — the one
whose meaning is "I have all four cardinal neighbors but no diagonal neighbors".
That's wrong for a solid lake interior: visually it looks like a small + shape
inside a uniform body of water.

The author has a 9-tile partial sheet that distinguishes corner cases. We need:

1. An 8-neighbor (corner-aware) autotile preset.
2. A way to declare a **partial** sheet (no isolated tile, no 1-corner notches).
3. A map-gen invariant that prevents the missing cases from ever occurring on
   liquid features.

## Authored tiles

The author provided these by index in their tileset (read row-major):

| Idx | Cardinals     | Corners       | Role label (proposed)        |
| --- | ------------- | ------------- | ---------------------------- |
| 204 | N, S          | (none valid)  | `pipeV`                      |
| 205 | S, E          | none          | `corner`                     |
| 206 | N, E, S       | none          | `tjunction`                  |
| 207 | N, E, S, W    | none          | `interiorBare` (the cross)   |
| 208 | S             | (none valid)  | `edge`                       |
| 253 | N, E, S, W    | NE, SE, SW, NW | `interiorFull`              |
| 254 | N, E, S       | NE, SE        | `tjunctionFull`              |
| 255 | S, E          | SE            | `cornerFull`                 |
| 256 | N, E, S, W    | NE, SE, SW    | `interior3` (missing 1 corner) |

There is **no** isolated tile (mask 0). Author confirmed they only have these 9.

## Mask scheme

Extended 8-bit mask:

```
bit 0  N   = 1
bit 1  E   = 2
bit 2  S   = 4
bit 3  W   = 8
bit 4  NE  = 16   (only meaningful if N+E both set)
bit 5  SE  = 32   (only meaningful if S+E both set)
bit 6  SW  = 64   (only meaningful if S+W both set)
bit 7  NW  = 128  (only meaningful if N+W both set)
```

Resolver MUST clear corner bits when their two adjacent cardinals are not both
set, so the lookup table doesn't need to enumerate impossible combinations.
This collapses the 256-entry space to the canonical 47.

## Preset: `blob47-partial-rotate`

Role-keyed authoring, identical authoring style to wang4:

```json
{
  "preset": "blob47-partial-rotate",
  "symmetry": { "rotate": true },
  "tiles": {
    "edge":           "208",
    "pipeV":          "204",
    "corner":         "205",
    "cornerFull":     "255",
    "tjunction":      "206",
    "tjunctionFull":  "254",
    "interiorBare":   "207",
    "interior3":      "256",
    "interiorFull":   "253"
  }
}
```

- `edge`, `pipeV`, `corner`, `cornerFull`, `tjunction`, `tjunctionFull`,
  `interior3` rotate (CW90) to fill all 4 cardinal orientations.
- `interiorBare` and `interiorFull` have rotational symmetry; no rotation
  needed (single canonical mask each).
- `pipeV` rotates to `pipeH`; both have rotational 180° symmetry so one
  authored tile + one rotation covers `cardinals=NS` and `cardinals=EW`.

CW90 corner table: NE→SE→SW→NW→NE (matches CW90 cardinal table N→E→S→W→N).

## Coverage of the 47 canonical cases

After rotation expansion the 9 authored tiles cover:

| Group                        | Count | Covered? | Source                |
| ---------------------------- | ----- | -------- | --------------------- |
| 0 cardinals (isolated)       | 1     | NO       | fallback to base      |
| 1 cardinal                   | 4     | yes      | edge × 4 rotations    |
| 2 cardinals, opposite        | 2     | yes      | pipeV × 2 rotations   |
| 2 cardinals, adjacent, no corner | 4 | yes      | corner × 4 rotations  |
| 2 cardinals, adjacent, corner    | 4 | yes      | cornerFull × 4 rot.   |
| 3 cardinals, 0 corners       | 4     | yes      | tjunction × 4         |
| 3 cardinals, 1 corner        | 8     | NO       | (gen invariant)       |
| 3 cardinals, 2 corners       | 4     | yes      | tjunctionFull × 4     |
| 4 cardinals, 0 corners       | 1     | yes      | interiorBare          |
| 4 cardinals, 1 corner        | 4     | NO       | (gen invariant)       |
| 4 cardinals, 2 corners       | 6     | NO       | (gen invariant)       |
| 4 cardinals, 3 corners       | 4     | yes      | interior3 × 4         |
| 4 cardinals, 4 corners       | 1     | yes      | interiorFull          |
| **Total covered**            | **28 / 47** |    |                       |

Uncovered cases (9): isolated, 3-cards-1-corner (×8), 4-cards-1-corner (×4),
4-cards-2-corners (×6) → 19 missing masks. We accept this and constrain the
generator.

## Map-gen "lake" invariant

A liquid blob must satisfy: for every liquid tile, the 8-neighbor pattern lands
on one of the 28 covered masks. Equivalently:

1. **No isolated liquid** (every liquid tile has ≥ 1 liquid cardinal neighbor).
2. **No "lone corner notch"**: if 3+ cardinals are liquid, the diagonal
   neighbors of that tile must be either *all-covered* or *all-empty in a
   rotation-symmetric way* — practically, the smoothing pass below enforces
   this.

Implementation: a CA-style smoothing pass on the liquid feature mask after
shape generation:

- Repeat until stable:
  - Any liquid cell with < 2 liquid cardinal neighbors → flip to non-liquid
    (kills isolated cells, thin appendages, narrow pipes < 2 wide).
  - Any non-liquid cell entirely surrounded by liquid (8 neighbors) → flip to
    liquid (fills 1-cell holes that would render as `interior3`/`2corners`/
    `1corner` cases).
  - Any non-liquid cell where 3+ cardinals are liquid → flip to liquid (fills
    the 1-cell concave notches that produce 4-cards-2-corners and similar).

Effect: liquid blobs become solid blobs with smooth borders; only the 28
covered tile masks ever appear. Visually this matches "lake" not "river" or
"thin stream".

## Tasks

- [x] **Schema** — extend `autotileConfig` with new preset enum value
      `blob47-partial-rotate`. Tile keys: `edge`, `pipeV`, `corner`,
      `cornerFull`, `tjunction`, `tjunctionFull`, `interiorBare`, `interior3`,
      `interiorFull`. Schema-level validation rejects others.
- [x] **Resolver** — extend `computeMask` in `src/rendering/autotile-resolver.ts`
      to compute 8-bit extended mask, with corner bits cleared when adjacent
      cardinals not both set. Make this conditional on autotile topology
      (preserve 4-bit path for wang4 family).
- [x] **Preset** — add `expandBlob47Partial` in `autotile-presets.ts`. Output
      mask keys are 8-bit extended masks. Rotation table extended to corners.
      Isolated mask (0) is intentionally absent → resolver falls back to base
      sprite key when no variant is found.
- [x] **sprite-pack.json** — migrate `liquid_wave` to the new preset with the
      9 indexes mapped to the role table above.
- [x] **Map-gen smoothing** — add a 3-rule smoothing pass in the liquid
      feature placement step. Iterate until stable. Add unit test that
      verifies output blobs only land on covered masks.
- [x] **Tests**
  - blob47 rotate table round-trip (4 rotations of each canonical role yield
    the expected extended masks).
  - Mask resolution drops invalid corner bits.
  - Fallback to base when mask=0 (isolated).
  - Smoothing pass: random input → all liquid cells have masks in covered set.
- [x] **Docs** — update `docs/guides/sprite-pack-authoring.md` autotile section
      with the new preset and the lake invariant note.
- [x] **Plan** — move this plan to `docs/plans/done/` in the implementation
      commit.

## Risks / open questions

- `wang4-9tile` and `blob47-partial-rotate` both reuse the role-name
  vocabulary (`edge`, `corner`, `tjunction`, etc.) but with different mask
  semantics. The resolver dispatches on preset name, so this is safe; but the
  authoring guide should be explicit that role names carry preset-specific
  meaning.
- Smoothing may shrink small ponds aggressively. If that's undesirable,
  alternative: enforce minimum blob size (e.g. ≥ 4×4) at generation time and
  skip blobs too small to satisfy the invariant.
- If the author later adds the missing 9 masks (or an isolated tile),
  promoting the preset to `blob47-rotate` (full) is straightforward — same
  role table, more entries.

## Addendum (post-merge): partial-corner roles

After shipping the base 9-role sheet (28 of 47 canonical masks) plus the
fill-uncovered-masks graceful fallback, three additional optional roles were
added to push direct authored coverage to 44 of 47:

- `tjunctionPartial` (cards NES + corner SE, mask 39): with `flipY: true`,
  one sprite covers all 8 `3-cardinal-1-corner` masks (4 rotations + 4
  vertically-flipped rotations).
- `crossPartial` (cards NESW + corner SW, mask 79): 4 rotations cover the 4
  `cross-with-1-corner` masks (79, 143, 31, 47).
- `crossDoublePartial` (cards NESW + corners SE+SW, mask 111): 4 rotations
  cover the 4 `cross-with-2-adjacent-corners` masks (111, 207, 159, 63).

The remaining uncovered cases (95, 175 — diagonal corner pairs on a cross)
degrade gracefully to `crossPartial`. The `flipY` symmetry option on roles
is preset-internal (the sprite-pack `symmetry` config still rejects flipX/flipY).
The `blob47-partial-rotate` preset also rejects `orient` on tiles (orient is
wang4-only).

