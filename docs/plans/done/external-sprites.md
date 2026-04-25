# External Sprite / Tileset Support

## Summary

Add the ability to load external images (individual PNGs or spritesheets/tilesets) for walls,
floors, items, monsters, etc. — replacing or supplementing the procedural sprite generation.
Introduce a `spriteKey` field on `Renderable` so entities can have unique sprite identifiers
independent of their ASCII glyph. Support material-based chromakey colorization so item sprites
automatically reflect their material without needing a sprite per combination.

## Requirements (EARS)

- WHEN a sprite pack configuration is provided, THE SYSTEM SHALL load external images and use
  them for tile/entity rendering.
- WHEN an individual sprite entry maps a key to an image URL, THE SYSTEM SHALL load that image
  and render it at tile resolution.
- WHEN an atlas entry maps a key to a region within a tileset image, THE SYSTEM SHALL slice
  the region and render it at tile resolution.
- WHEN a sprite entry has `materialChromakey: true`, THE SYSTEM SHALL generate a variant
  for each registered material by replacing chromakey-colored pixels with the material's
  `fgColor`, preserving brightness gradients.
- IF a sprite key is missing from the loaded pack, THEN THE SYSTEM SHALL fall back to
  procedural generation for that sprite.
- IF image loading fails for a sprite, THEN THE SYSTEM SHALL fall back to the procedural
  sprite for that key.
- THE SYSTEM SHALL continue to work identically when no sprite pack is configured
  (backwards-compatible).
- WHEN rendering an entity in tile mode, THE SYSTEM SHALL look up the sprite by
  `spriteKey` first, then fall back to `glyph`.
- WHEN `spriteKey` is omitted from a Renderable, THE SYSTEM SHALL default to using `glyph`
  as the sprite key (backwards-compatible).
- THE SYSTEM SHALL accept source images of any size and scale them to `TILE_SIZE` at load
  time. Square images are recommended but not required.

## Design

### Sprite Key Resolution

The `Renderable` component gains an optional `spriteKey?: string` field. Lookup priority:

1. `spriteKey` (e.g. `'dagger'`, `'human'`, `'targetDummy'`)
2. `glyph` (e.g. `'/'`, `'@'`, `'d'`)
3. Procedural fallback

This decouples the sprite identity from the ASCII character, so:

- Different weapon base types (`dagger`, `longSword`, `warAxe`) can each have unique sprites
  even though they all share glyph `/`.
- Different races (`human`, `dwarf`, `elf`) can each have unique sprites
  even though they all share glyph `@`.
- Unmapped entities still render correctly via glyph → procedural fallback.

### How Content Maps to spriteKey

| Content layer | spriteKey source | Example |
|---------------|-----------------|---------|
| Creatures (`creature()` builder) | `input.id` (enemy id) | `'targetDummy'`, `'combatDummy'` |
| Player (`player()` builder) | Race id | `'human'`, `'dwarf'`, `'elf'` |
| Material items (`materialItem()`) | Base type id | `'dagger'`, `'longSword'`, `'buckler'` |
| Consumables (`consumable()`) | `input.id` | `'healPotion'` |
| Map tiles | Named key (unchanged) | `'wall'`, `'floor'`, `'stairsDown'` |

### Config Format (`SpritePackConfig`)

```ts
interface SpritePackConfig {
  name: string;
  atlases?: Record<string, AtlasConfig | string>;
  sprites: Record<string, SpriteEntry | string>;
}

interface AtlasConfig {
  url: string;
  tileWidth?: number;
  tileHeight?: number;
}

type SpriteEntry =
  | ImageSpriteEntry
  | AtlasIndexSpriteEntry
  | AtlasRegionSpriteEntry;

interface ImageSpriteEntry {
  type: 'image';
  url: string;
  materialChromakey?: boolean;
  chromakeyColor?: string;      // defaults to '#FFFFFF'
}

interface AtlasIndexSpriteEntry {
  type: 'atlas';
  atlas: string;
  index: number;
  materialChromakey?: boolean;
  chromakeyColor?: string;
}

interface AtlasRegionSpriteEntry {
  type: 'atlas';
  atlas: string;
  x: number;
  y: number;
  w?: number;
  h?: number;
  materialChromakey?: boolean;
  chromakeyColor?: string;
}
```

- **Index mode** (preferred): `{ type: 'atlas', atlas: 'dungeon', index: 5 }` — the loader
  computes pixel coords from the atlas `tileWidth`/`tileHeight` and the image width:
  `cols = imgWidth / tileWidth; x = (index % cols) * tileWidth;
  y = floor(index / cols) * tileHeight`
- **Explicit mode**: `{ type: 'atlas', atlas: 'dungeon', x: 32, y: 16, w: 16, h: 16 }` —
  for non-uniform atlases or partial-tile regions.
- **Shorthand**: `"wall": "sprites/wall.png"` → `{ type: 'image', url: 'sprites/wall.png' }`.
- **Material chromakey**: `materialChromakey: true` triggers auto-generation of per-material
  variants at load time.

### Material Chromakey Colorization

For items that combine a base type with a material (e.g., iron dagger vs bone dagger), sprites
can designate a chromakey color region that gets replaced with the material's `fgColor`.

**Authoring workflow** (e.g., using game-icons.net SVGs):

1. Color the "fixed" parts of the sprite (handle, guard, pommel) to their final colors
2. Leave the "material" part (blade) in the chromakey color (white by default)
3. Export as PNG at any comfortable resolution (128×128 recommended)
4. Reference in sprite pack with `materialChromakey: true`

**At load time**, for each sprite with `materialChromakey: true`:

1. Load the base image
2. For each material registered in the game, generate a variant canvas
3. Replace chromakey pixels with the material's `fgColor`, preserving brightness:
   `newChannel = materialChannel × (pixelBrightness / 255)`
4. Store as `${spriteKey}-${materialId}` in the SpriteMap (e.g., `dagger-iron`)

Hand-crafted `${spriteKey}-${materialId}` entries in the sprite pack take priority over
auto-generated variants.

### Sprite Key Lookup Chain

For material items, the full sprite lookup chain is:

```text
${baseType}-${material} → first matching spriteRules entry → ${baseType} → ${glyph} → procedural
```

`spriteRules` is an optional ordered array. Each rule matches a base sprite key
and requires every listed final item tag to be present on the renderable. The
first matching rule wins, so authors can choose priority directly in the file:

```jsonc
{
  "spriteRules": [
    {
      "base": "armor",
      "tags": ["material.metal"],
      "sprite": { "type": "atlas", "atlas": "items", "index": 116 }
    },
    {
      "base": "armor",
      "tags": ["armor.heavy"],
      "sprite": { "type": "atlas", "atlas": "items", "index": 117 }
    }
  ]
}
```

Rule `sprite` values accept the same shapes as normal `sprites` entries:
shorthand strings, image descriptors, atlas index descriptors, and atlas region
descriptors. Exact `${baseType}-${material}` entries still take priority over
all tag rules.

For non-material entities (creatures, consumables, tiles):

```text
${spriteKey} → ${glyph} → procedural
```

#### Example sprite pack

```jsonc
{
  "name": "fantasy-tileset",
  "atlases": {
    "dungeon": { "url": "sprites/dungeon.png", "tileWidth": 16, "tileHeight": 16 },
    "creatures": { "url": "sprites/creatures.png", "tileWidth": 16, "tileHeight": 16 }
  },
  "sprites": {
    // Map tiles — atlas by index (tile 0, 1, 2 in the dungeon sheet)
    "wall":       { "type": "atlas", "atlas": "dungeon", "index": 0 },
    "floor":      { "type": "atlas", "atlas": "dungeon", "index": 1 },
    "stairsDown": { "type": "atlas", "atlas": "dungeon", "index": 2 },

    // Races — individual images (any resolution, scaled at load time)
    "human": "sprites/races/human.png",
    "dwarf": "sprites/races/dwarf.png",
    "elf":   "sprites/races/elf.png",

    // Enemies — atlas by index
    "orc":          { "type": "atlas", "atlas": "creatures", "index": 0 },
    "troll":        { "type": "atlas", "atlas": "creatures", "index": 1 },
    "targetDummy":  { "type": "atlas", "atlas": "creatures", "index": 2 },

    // Weapons — chromakey sprites auto-generate per-material variants
    // (blade area is white, handle/guard are pre-colored)
    "dagger":    { "type": "image", "url": "sprites/weapons/dagger.png",
                   "materialChromakey": true },
    "longSword": { "type": "image", "url": "sprites/weapons/longsword.png",
                   "materialChromakey": true },
    "warAxe":    { "type": "image", "url": "sprites/weapons/waraxe.png",
                   "materialChromakey": true },

    // Override: hand-crafted bone dagger takes priority over auto-generated
    "dagger-bone": "sprites/weapons/dagger-bone-custom.png",

    // Glyph-level fallback: weapons without a spriteKey match use this
    "/": "sprites/weapons/generic-weapon.png",

    // Armor — chromakey for material areas
    "armor": { "type": "image", "url": "sprites/armor/plate.png",
               "materialChromakey": true },

    // Consumables — no chromakey needed
    "healPotion": "sprites/items/health-potion.png"
  }
}
```

### Sprite Size Handling

Source images can be **any size** — they are scaled to `TILE_SIZE` at load time via
`ctx.drawImage()`. Square images are recommended but non-square images are stretched to fit.
Higher resolution sources (e.g., 128×128) scale down cleanly. Atlas tiles must be uniform
within a single atlas (all share the declared `tileWidth`/`tileHeight`).

### Architecture

- `TileRenderer` starts with procedural sprites (sync, instant).
- `loadSpritePack(config)` loads external images async, generates chromakey variants,
  then replaces the sprites map.
- Sprite lookup in `TileRenderer.renderEntities()` checks
  `spriteKey-materialId → spriteKey → glyph` as the key chain.
- No architectural changes to BaseRenderer, AsciiRenderer, render system, or camera logic.

### Files Changed

| File | Change |
|------|--------|
| `src/components/renderable.ts` | Add optional `spriteKey` and `materialId` fields |
| `src/content/builders.ts` | Wire `spriteKey` from content id; wire `materialId` |
| `src/rendering/sprite-config.ts` | NEW — config types |
| `src/rendering/sprite-loader.ts` | NEW — async image loader + chromakey variant generator → SpriteMap |
| `src/rendering/tile-renderer.ts` | Use composite key lookup; add `loadSpritePack()` |
| `src/rendering/sprite-urls.ts` | Invalidate cache on sprite swap |
| `src/rendering/index.ts` | Export new types |
| `src/game/game.ts` | Wire up sprite pack loading |

## Checklist

- [x] Add `spriteKey` and `materialId` to Renderable component
- [x] Wire `spriteKey` from content ids in builders (`creature`, `player`,
  `materialItem`, `consumable`)
- [x] Wire `materialId` from material in `materialItem` builder
- [x] Create sprite config types (`sprite-config.ts`)
- [x] Implement sprite loader with atlas index support (`sprite-loader.ts`)
- [x] Implement chromakey variant generation in sprite loader
- [x] Update TileRenderer with composite key lookup + `loadSpritePack()`
- [x] Update sprite-urls.ts cache invalidation
- [x] Update rendering index exports
- [x] Wire up in Game class
- [x] Add sample sprite pack config
- [x] Write tests for sprite loader (parseHexColor, normalizeEntry, isAtlasIndex)
- [x] Run full test suite + build
- [x] Peer review
