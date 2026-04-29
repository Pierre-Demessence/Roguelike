# Sprite Pack Authoring Guide

How to create a sprite pack JSON for the roguelike renderer. This covers the
`sprites` map, weighted terrain variants, autotile, families, and transform refs.

Schema: `public/sprite-pack.schema.json`. Use
`$schema: "../sprite-pack.schema.json"` in your pack file for IDE validation.

## Sprite Sources

A sprite key maps to one of four forms:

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
active terrain material, race, or class colour at draw time.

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
the four cardinal neighbours (N, E, S, W) to compute a **4-bit Wang mask**,
then picks the matching variant from a table of 16 entries.

### Wang Mask Convention

Each neighbour that connects sets one bit:

```
N = bit 0 (value 1)
E = bit 1 (value 2)
S = bit 2 (value 4)
W = bit 3 (value 8)
```

Mask = N + E + S + W, range 0–15. Bit is **set** when the neighbour connects;
**clear** (0) when it doesn't. Out-of-bounds and unexplored cells never
connect.

### Visual Reference Table

Map coordinates: North = up, East = right. Connected neighbours shown filled.

```
Mask  0 (0000)  Isolated block — no neighbours connect
      ░░░
      ░█░
      ░░░

Mask  1 (0001)  Edge — connects N only
      ░█░
      ░█░
      ░░░

Mask  2 (0010)  Edge — connects E only
      ░░░
      ░██
      ░░░

Mask  3 (0011)  Corner — N + E
      ░█░
      ░██
      ░░░

Mask  4 (0100)  Edge — connects S only
      ░░░
      ░█░
      ░█░

Mask  5 (0101)  Vertical pipe — N + S (no E/W)
      ░█░
      ░█░
      ░█░

Mask  6 (0110)  Corner — E + S
      ░░░
      ░██
      ░█░

Mask  7 (0111)  T-junction — N + E + S (missing W)
      ░█░
      ░██
      ░█░

Mask  8 (1000)  Edge — connects W only
      ░░░
      ██░
      ░░░

Mask  9 (1001)  Corner — N + W
      ░█░
      ██░
      ░░░

Mask 10 (1010)  Horizontal pipe — E + W (no N/S)
      ░░░
      ███
      ░░░

Mask 11 (1011)  T-junction — N + E + W (missing S)
      ░█░
      ███
      ░░░

Mask 12 (1100)  Corner — S + W
      ░░░
      ██░
      ░█░

Mask 13 (1101)  T-junction — N + S + W (missing E)
      ░█░
      ██░
      ░█░

Mask 14 (1110)  T-junction — E + S + W (missing N)
      ░░░
      ███
      ░█░

Mask 15 (1111)  Interior — all four neighbours connect
      ░█░
      ███
      ░█░
```

### Defining Variants

Variants are keyed by mask string `"0"` through `"15"`. Each value is a full
sprite entry (concrete or transform ref). All 16 must be present — the schema
rejects incomplete tables.

```jsonc
"autotile": {
  "mode": "sameSprite",
  "variants": {
    "0":  { "type": "atlas", "atlas": "kenney", "index": 5 },   // isolated
    "1":  { "type": "atlas", "atlas": "kenney", "index": 6 },   // N edge
    "2":  { "ref": "wall_edge", "rotate": 90 },                 // E edge (rotated)
    // … all 16
    "15": { "type": "atlas", "atlas": "kenney", "index": 10 }   // interior
  }
}
```

### Transform Refs for Variants

Instead of painting all 16 sprites by hand, paint a base set and rotate/flip:

- **4 edges** (masks 1, 2, 4, 8) — one edge sprite + 0°/90°/180°/270° rotate.
- **4 outer corners** (masks 3, 6, 9, 12) — one corner sprite + same.
- **4 inner corners / T-junctions** (masks 7, 11, 13, 14) — one sprite + rotate.
- **Isolated** (mask 0) and **interior** (mask 15) — one sprite each.
- Plus masks 5 and 10 (straight pipes) — one sprite each, or rotated edge.

The fixture pack at `src/test/fixtures/autotile-pack.json` shows this in
practice.

### 9-Tile Tileset Mapping

Many tilesets (RPG Maker, Kenney, Oryx, etc.) use a 3×3 grid of 9 tiles
instead of 16:

```
[0] [1] [2]
[3] [4] [5]
[6] [7] [8]
```

Where typically `[0]` = isolated corner, `[1]` = top edge, `[2]` = other
corner, `[3]` = left edge, `[4]` = interior, `[5]` = right edge, `[6]` =
bottom-left corner, `[7]` = bottom edge, `[8]` = bottom-right corner.

Mapping the 9 tiles to the 16 masks using transform refs:

```jsonc
"0":  { "ref": "tileset_corner", "rotate": 0 },     // grid [0]
"1":  { "ref": "tileset_edge",   "rotate": 0 },     // grid [1] top
"2":  { "ref": "tileset_edge",   "rotate": 90 },    // grid [1] right
"3":  { "ref": "tileset_corner", "rotate": 270 },   // grid [2] (rotated)
"4":  { "ref": "tileset_edge",   "rotate": 180 },   // grid [1] bottom
"5":  { "type": "atlas", "atlas": "ts", "index": 1 }, // grid [1] — straight pipe, no rotate needed
"6":  { "ref": "tileset_corner", "rotate": 180 },   // grid [8] (rotated)
"7":  { "type": "atlas", "atlas": "ts", "index": 1 }, // grid [1] — T-junction needs dedicated paint
"8":  { "ref": "tileset_edge",   "rotate": 270 },   // grid [1] left
"9":  { "ref": "tileset_corner", "rotate": 90 },    // grid [6] (rotated)
"10": { "type": "atlas", "atlas": "ts", "index": 1 }, // grid [1] — horizontal pipe
"11": { "type": "atlas", "atlas": "ts" /* dedicated */ }, // T-junction
"12": { "ref": "tileset_corner", "rotate": 0 },     // grid [6] (flipped)
"13": { "type": "atlas", "atlas": "ts" /* dedicated */ }, // T-junction
"14": { "type": "atlas", "atlas": "ts" /* dedicated */ }, // T-junction
"15": { "type": "atlas", "atlas": "ts", "index": 4 } // interior
```

Note that a pure 9-tile set **does not cover all 16 masks** without
additional tiles. Masks 5, 7, 10, 11, 13, 14 (pipes and T-junctions) need
either dedicated sprites or careful reuse of edge/interior tiles. The simplest
approach: paint at least edge, corner, and T-junction base sprites, then rotate
to fill.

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
rendering `basalt_wall`, `ice_wall`, or `cut_stone_wall`.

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

The schema enforces at load time:
- All 16 wang4 masks present when `autotile` is declared.
- `autotile.mode` is `"sameSprite"` or `"family"`.
- `autotile.family` references an existing `families` entry.
- `families` entries reference existing sprite keys.
- Transform `ref` values point to existing, non-autotile, non-ref sprites.
- `rotate` is 0, 90, 180, or 270.

Load-time errors include the sprite key at fault.
