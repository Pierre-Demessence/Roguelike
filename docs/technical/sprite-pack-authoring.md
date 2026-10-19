# Sprite Pack Authoring Guide

How to create a sprite pack JSON for the roguelike renderer. This covers the
`sprites` map, weighted terrain variants, autotile, families, and transform refs.

Schema: `public/sprite-pack.schema.json`. Use
`$schema: "./sprite-pack.schema.json"` in a pack file that sits next to the
schema (as `public/sprite-pack.json` does) for IDE validation. How the renderer
uses the pack at draw time: [rendering.md](rendering.md).

## Sprite Sources

A sprite key maps to one of five forms:

- **Shorthand string** — `{ "type": "image", "url": value }`.
- **Image** — a standalone image file.
- **Atlas index** — flat tile index in an atlas image (left-to-right,
  top-to-bottom, 0-based).
- **Atlas region** — pixel region (x, y, w, h) in an atlas.
- **Transform ref** — `{ "ref": "<key>", "rotate": 90, "flipX": false, "flipY": false }`.
  Points at another sprite key; transforms apply in order flipX → flipY →
  rotate (clockwise degrees: 0, 90, 180, or 270). The target must be a
  concrete sprite, not another ref or an autotile sprite.

`materialChromakey: true` marks a sprite as tintable — chromakey pixels
(white by default, or set via `chromakeyColor`) are colorized to match the
active tile, material, race, or class colour at draw time.

## Weighted Terrain Variants

Terrain tiles (`floor`, `wall`, `stairsDown`) carry a `visualSeed` on the map
grid. `terrainVariants` defines weighted lists; the seed picks a stable variant
so the same tile always gets the same look:

```jsonc
"terrainVariants": {
  "floor": [
    { "spriteKey": "floor", "weight": 80 },
    { "spriteKey": "floor-stones", "weight": 10 },
    { "spriteKey": "floor-cracked", "weight": 10 }
  ]
}
```

A tile whose chosen variant key is missing from `sprites` falls back to the
base terrain key.

## Autotile

Autotile makes adjacent tiles connect visually — walls flow into corners,
edges, T-junctions, and interior fills instead of repeating the same sprite.

A sprite declares an `autotile` block, and at draw time the renderer checks
the four cardinal neighbours (N, E, S, W) to compute a **4-bit Wang mask**
(0–15), then picks the matching variant from a table the loader expanded
from the **preset** declared by the author.

You **never write the 16-entry mask table by hand**. You pick a preset and
declare a small set of tiles by **role** (`edge`, `corner`, `interior`, …);
the loader fills in the rest using rotation and the preset's mask layout.

### Wang Mask Convention

Each connected neighbour sets one bit:

```
N = bit 0 (value 1)
E = bit 1 (value 2)
S = bit 2 (value 4)
W = bit 3 (value 8)
```

Mask = N + E + S + W, range 0–15. Bit is set when the neighbour connects;
clear when it doesn't. Out-of-bounds and unexplored cells never connect.

### Choosing a Preset

| Preset | Topology | Layout | Best for | Coverage |
|---|---|---|---|---|
| `wang4` | 4-neighbor | scattered | atlases where the autotile sprites are not contiguous (typical for Kenney/Oryx single-sprite picks) | full 16 with `symmetry.rotate` from 6 roles, or 16 explicit roles |
| `wang4-strip` | 4-neighbor | contiguous strip (1×16 or 16×1) | atlases that ship a complete 16-cell strip | full 16, no rotation needed |
| `wang4-9tile` | 4-neighbor | contiguous 3×3 | RPG Maker A2 / 9-tile tilesets | 9 of 16 masks; relies on map generator avoiding pipes/T-junctions or on `fallbacks` |
| `blob47-partial-rotate` | 8-neighbor | scattered | partial blob47 sheets that distinguish corner-aware tiles (e.g. lakes/lava) | 28 of 47 canonical masks from 9 roles, plus graceful corner-bit degradation for the remaining 19 |

Default for hand-painted Kenney/Oryx walls: `wang4` with `symmetry.rotate = true`
and 6 roles (`isolated`, `edge`, `corner`, `tjunction`, `pipeV`, `interior`).

For solid-body liquid features (water/lava lakes) on packs that ship a
corner-aware sheet, prefer `blob47-partial-rotate`. The 4-neighbor presets
collapse all 4-cardinal cases to a single "cross" tile, which renders incorrectly
inside a body of water (where the visually correct tile is a fully solid
interior). See [Roles for blob47-partial-rotate](#blob47-partial-rotate-roles)
below.

### Roles and Canonical Orientation

`wang4` defines these roles. With `symmetry.rotate = true`, declare the **canonical**
orientation; the loader derives the other rotations clockwise.

| Role | Canonical orient | Mask covered (rotate=true) | After rotation |
|---|---|---|---|
| `isolated` | none | 0 | (rotation-invariant) |
| `edge` | S | 4 | 4, 8, 1, 2 |
| `corner` | SE | 6 | 6, 12, 9, 3 |
| `tjunction` | missingW | 7 | 7, 14, 13, 11 |
| `pipeV` | NS | 5 | 5, 10 |
| `pipeH` | EW | 10 | (covered by `pipeV`'s rotation; declare only one of the two) |
| `interior` | all4 | 15 | (rotation-invariant) |

When `symmetry.rotate = false`, you instead supply up to 16 explicit roles:
`n`, `e`, `s`, `w`, `ne`, `se`, `sw`, `nw`, `pipeV`, `pipeH`, `missingN`,
`missingE`, `missingS`, `missingW`, `isolated`, `interior`.

A role tile may carry an `orient` field (`N`, `E`, ..., `iso`, `all4`) that
overrides the role's canonical orientation; a non-canonical `orient` requires
`symmetry.rotate = true`.

### Defining Tiles

```jsonc
"wallauto": {
  "type": "atlas",
  "atlas": "kenney-roguelikedungeon",
  "index": 843,
  "autotile": {
    "preset": "wang4",
    "mode": "sameSprite",
    "symmetry": { "rotate": true },
    "tiles": {
      "isolated":  { "type": "atlas", "atlas": "kenney-roguelikedungeon", "index": 843 },
      "edge":      { "ref": "wall_edge_s" },
      "corner":    { "ref": "wall_corner_se" },
      "tjunction": { "ref": "wall_tjunction_missingW" },
      "pipeV":     { "ref": "wall_pipe_ns" },
      "interior":  { "ref": "wall_interior" }
    }
  }
}
```

Each tile may be either:
- an **inline sprite entry** (`{ type, atlas, index, … }`), or
- a **transform ref** (`{ ref, rotate?, flipX?, flipY? }`) pointing at a
  separately-declared sprite.

The loader applies rotation on top of any `rotate` already on a ref tile, so a
ref pointing at a 90°-rotated sprite plus a derived 90° step ends up at 180°.

You can also redirect a missing role to another covered role with `fallbacks`:

```jsonc
"autotile": {
  "preset": "wang4",
  "symmetry": { "rotate": true },
  "tiles": {
    "isolated": { "ref": "wall_iso" },
    "edge":     { "ref": "wall_edge_s" },
    "corner":   { "ref": "wall_corner_se" },
    "interior": { "ref": "wall_interior" }
  },
  "fallbacks": {
    "tjunction": "interior",
    "pipeV":     "edge",
    "pipeH":     "edge"
  }
}
```

Fallback values may be a role name or a numeric mask string (e.g. `"15"`).

### Contiguous Layouts

For `wang4-strip`:

```jsonc
"autotile": {
  "preset": "wang4-strip",
  "source": {
    "atlas": "myatlas",
    "layout": "contiguous",
    "origin": [0, 0],
    "shape":  [1, 16]
  }
}
```

The 16 cells are read in row-major order (or `colMajor` if you set
`source.order`). Cell *i* maps directly to mask *i*.

For `wang4-9tile`:

```jsonc
"autotile": {
  "preset": "wang4-9tile",
  "source": {
    "atlas": "myatlas",
    "layout": "contiguous",
    "origin": [0, 0]
  },
  "fallbacks": {
    "pipeV":     "interior",
    "pipeH":     "interior",
    "tjunction": "interior"
  }
}
```

The 9 cells map to outer corners, edges, and the interior; the remaining
masks (isolated, both pipes, all four T-junctions) are uncovered. The loader
**warns** at pack load time listing the uncovered masks. Three options:

1. **Trust the map generator** — if rooms are guaranteed wide enough never
   to produce isolated cells / pipes / T-junctions, accept the warning.
2. **Declare role-keyed `fallbacks`** that redirect missing roles to a covered role.
3. **Use `overrides`** to pin specific masks:

   ```jsonc
   "overrides": {
     "0": { "type": "atlas", "atlas": "myatlas", "index": 42 }
   }
   ```

Overrides win over preset expansion; fallbacks fill in roles whose tile is
not declared.

### blob47-partial-rotate Roles

`blob47-partial-rotate` is for **8-neighbor** autotiling — it distinguishes
diagonal (corner) connections, which `wang4` cannot. Use it when the sheet
provides a tile for "fully surrounded" interior that visually differs from
the "4-cardinal cross" tile (typical of lake/lava/blob bodies).

The preset accepts a partial sheet of 9 canonical roles plus `symmetry.rotate`,
which expand to 28 of the 47 canonical 8-neighbor masks. Add the optional
`tjunctionPartial` role to also cover the 8 "3-cardinal-1-corner" cases via
rotate + flipY, `crossPartial` to cover the 4 "cross-with-1-corner"
cases via rotate, and `crossDoublePartial` to cover the 4 "cross-with-2-
adjacent-corners" cases via rotate. Every other reachable mask is filled
in by **graceful degradation**: corner bits are dropped one-by-one until
a covered mask is found, so the tile keeps the correct cardinal outline
at the cost of inner-corner fills. The `lake` generator's smoothing
pass exists primarily to reduce visible degradation artifacts in liquid
bodies.

| Role | Cardinals | Corners | Mask | After CW90 rotation |
|---|---|---|---|---|
| `edge` | S | — | 4 | 4, 8, 1, 2 |
| `pipeV` | NS | — | 5 | 5, 10 (rot2 symmetric) |
| `corner` | SE | — | 6 | 6, 12, 9, 3 |
| `cornerFull` | SE | SE | 38 | 38, 76, 137, 19 |
| `tjunction` | NES | — | 7 | 7, 14, 13, 11 |
| `tjunctionPartial` | NES | SE | 39 | 39, 78, 141, 27 (+ flipY mirror covers 23, 46, 77, 139) |
| `tjunctionFull` | NES | NE+SE | 55 | 55, 110, 205, 155 |
| `interiorBare` | NESW | — | 15 | (rotation-invariant) |
| `crossPartial` | NESW | SW | 79 | 79, 143, 31, 47 |
| `crossDoublePartial` | NESW | SE+SW | 111 | 111, 207, 159, 63 |
| `interior3` | NESW | NE+SE+SW (missing NW) | 127 | 127, 239, 223, 191 |
| `interiorFull` | NESW | all 4 | 255 | (rotation-invariant) |

Mask layout: bits 0–3 are cardinals (N=1, E=2, S=4, W=8); bits 4–7 are corners
(NE=16, SE=32, SW=64, NW=128). A corner bit is meaningful only when both its
adjacent cardinals are set, which collapses 256 raw combinations to 47.

`symmetry.rotate=true` is **required** — the canonical role tile is rotated
CW90 to fill the other orientations. Both halves of the mask (cardinals and
corners) rotate independently within their 4-bit fields:

- N → E → S → W → N
- NE → SE → SW → NW → NE

`fallbacks` are **not** supported for this preset. Pair it with a map
generator that produces only the 28 covered masks; see the lake generator's
"lake invariant" two-pass smoothing.

Example (`liquid_wave` in `public/sprite-pack.json`):

```jsonc
"liquid_wave": {
  "type": "atlas", "atlas": "kenney", "index": 207, "materialChromakey": true,
  "autotile": {
    "preset": "blob47-partial-rotate",
    "mode": "sameSprite",
    "symmetry": { "rotate": true },
    "tiles": {
      "edge":          { "ref": "liquid_end" },
      "pipeV":         { "ref": "liquid_path" },
      "corner":        { "ref": "liquid_corner" },
      "cornerFull":    { "ref": "liquid_cornerfull" },
      "tjunction":     { "ref": "liquid_t" },
      "tjunctionPartial": { "ref": "liquid_tpartial" },
      "tjunctionFull": { "ref": "liquid_pathfull" },
      "crossPartial":  { "ref": "liquid_crosspartial" },
      "crossDoublePartial": { "ref": "liquid_crossdoublepartial" },
      "interiorBare":  { "ref": "liquid_cross" },
      "interior3":     { "ref": "liquid_tfull" },
      "interiorFull":  { "ref": "liquid_middle" }
    }
  }
}
```

### Connection Modes

- **`sameSprite`** (default): two cells connect only if they draw the exact
  same sprite key.
- **`family`**: connects to any sprite key listed in the same top-level
  `families` group. Useful when different wall types should blend at
  transitions:

```jsonc
"families": {
  "walls": ["basalt_wall", "ice_wall", "cut_stone_wall"]
}
```

A sprite with `"mode": "family", "family": "walls"` connects to any neighbour
rendering one of those keys.

### Autotile vs. Weighted Variants

A sprite that declares `autotile` opts out of `terrainVariants` — autotile and
weighted variants are mutually exclusive. If you want both (multiple wall
themes that each autotile), define separate sprite keys for each theme.

## Entity Sprite Lookup

Entity sprites use a priority chain (documented in `sprite-resolver.ts`):

1. Hand-authored exact key (e.g. `helmet-iron`).
2. First matching `spriteRules` entry by base key + tags.
3. Generated chromakey key (tintable base sprite colorized to material).
4. Base sprite key (e.g. `helmet`).
5. Glyph key (e.g. `^`).
6. Procedural glyph drawing.

`spriteRules` are ordered — the first rule whose `base` and all `tags` match
wins. Authors control whether `helmet-material.metal` or `helmet-armor.heavy`
takes priority by ordering the rules.

## Validation

The JSON schema (IDE) and the loader (`sprite-loader.ts`, `autotile-presets.ts`)
enforce at load time:
- `autotile.preset` is one of `wang4`, `wang4-strip`, `wang4-9tile`, `blob47-partial-rotate`.
- Each declared role exists in the preset's role catalog.
- `autotile.mode` is `"sameSprite"` or `"family"`.
- `autotile.family` references an existing `families` entry.
- `families` entries reference existing sprite keys.
- Transform `ref` values point to existing, non-autotile, non-ref sprites.
- `rotate` is 0, 90, 180, or 270.
- `fallbacks` form no cycles, and are not allowed with `blob47-partial-rotate`.

Uncovered masks emit a **warning** (not an error). Authors who know their
map structure never produces those masks may accept the warning; otherwise
add `fallbacks` or `overrides`.

Load-time errors include the sprite key at fault.
