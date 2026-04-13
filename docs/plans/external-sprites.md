# External Sprite / Tileset Support

## Summary

Add the ability to load external images (individual PNGs or spritesheets/tilesets) for walls,
floors, items, monsters, etc. — replacing or supplementing the procedural sprite generation.
Introduce a `spriteKey` field on `Renderable` so entities can have unique sprite identifiers
independent of their ASCII glyph.

## Requirements (EARS)

- WHEN a sprite pack configuration is provided, THE SYSTEM SHALL load external images and use
  them for tile/entity rendering.
- WHEN an individual sprite entry maps a key to an image URL, THE SYSTEM SHALL load that image
  and render it at tile resolution.
- WHEN an atlas entry maps a key to a region within a tileset image, THE SYSTEM SHALL slice
  the region and render it at tile resolution.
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
  | { type: 'image'; url: string }
  | { type: 'atlas'; atlas: string; index: number }
  | { type: 'atlas'; atlas: string; x: number; y: number; w?: number; h?: number };
```

- **Index mode** (preferred): `{ type: 'atlas', atlas: 'dungeon', index: 5 }` — the loader
  computes pixel coords from the atlas `tileWidth`/`tileHeight` and the image width:
  `cols = imgWidth / tileWidth; x = (index % cols) * tileWidth; y = floor(index / cols) * tileHeight`
- **Explicit mode**: `{ type: 'atlas', atlas: 'dungeon', x: 32, y: 16, w: 16, h: 16 }` —
  for non-uniform atlases or partial-tile regions.
- **Shorthand**: `"wall": "sprites/wall.png"` → `{ type: 'image', url: 'sprites/wall.png' }`.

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

    // Races — individual images
    "human": "sprites/races/human.png",
    "dwarf": "sprites/races/dwarf.png",
    "elf":   "sprites/races/elf.png",

    // Enemies — atlas by index
    "orc":          { "type": "atlas", "atlas": "creatures", "index": 0 },
    "troll":        { "type": "atlas", "atlas": "creatures", "index": 1 },
    "targetDummy":  { "type": "atlas", "atlas": "creatures", "index": 2 },

    // Weapons — each base type gets its own sprite
    "dagger":    "sprites/weapons/dagger.png",
    "longSword": "sprites/weapons/longsword.png",
    "warAxe":    "sprites/weapons/waraxe.png",

    // Glyph-level fallback: any weapon without a spriteKey match uses this
    "/": "sprites/weapons/generic-weapon.png",

    // Consumables
    "healPotion": "sprites/items/health-potion.png"
  }
}
```

### Architecture

- `TileRenderer` starts with procedural sprites (sync, instant).
- `loadSpritePack(config)` loads external images async, then replaces sprites map.
- Sprite lookup in `TileRenderer.renderEntities()` checks `spriteKey ?? glyph` as the key.
- No architectural changes to BaseRenderer, AsciiRenderer, render system, or camera logic.

### Files Changed

| File | Change |
|------|--------|
| `src/components/renderable.ts` | Add optional `spriteKey` field to `Renderable` |
| `src/content/builders.ts` | Wire `spriteKey` from content id in builders |
| `src/rendering/sprite-config.ts` | NEW — config types |
| `src/rendering/sprite-loader.ts` | NEW — async image loader → SpriteMap |
| `src/rendering/tile-renderer.ts` | Use `spriteKey ?? glyph` for lookup; add `loadSpritePack()` |
| `src/rendering/sprite-urls.ts` | Invalidate cache on sprite swap |
| `src/rendering/index.ts` | Export new types |
| `src/game/game.ts` | Wire up sprite pack loading |

## Checklist

- [ ] Add `spriteKey` to Renderable component
- [ ] Wire `spriteKey` from content ids in builders
- [ ] Create sprite config types (`sprite-config.ts`)
- [ ] Implement sprite loader (`sprite-loader.ts`)
- [ ] Update TileRenderer with `spriteKey` lookup + `loadSpritePack()`
- [ ] Update sprite-urls.ts cache invalidation
- [ ] Update rendering index exports
- [ ] Wire up in Game class
- [ ] Add sample sprite pack config
- [ ] Write tests for sprite loader
- [ ] Run full test suite + build
- [ ] Peer review
