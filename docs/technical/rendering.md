# Rendering & UI

## Renderer Architecture

The renderer uses a **Template Method** pattern with an abstract base class
and two concrete implementations.

### Class Hierarchy

```text
BaseRenderer (abstract)  — src/rendering/base-renderer.ts
├── AsciiRenderer         — src/rendering/ascii-renderer.ts
└── TileRenderer          — src/rendering/tile-renderer.ts
```

- **`BaseRenderer`**: Shared logic — canvas init, viewport sizing, and the
  `render(world, map)` orchestrator. The viewport covers the window
  (`computeViewport` in `viewport.ts`, rounded up, width capped at 80 cells) and
  `resize()` refits it when the window resizes; the canvas is shown at its buffer
  size, never scaled by CSS. It reads the camera entity
  (`world.cameraTag` / `world.cameras`) and the hero's `Vision`, then draws map,
  entities, player indicator, stack badges, auto-path overlay, targeting
  overlays and hover highlight. Subclasses implement `clear()`, `renderMap()`
  and `renderEntities()`.
- **`AsciiRenderer`**: Monospace glyphs with character-centering offsets.
- **`TileRenderer`**: Sprites from the loaded sprite pack (`sprite-loader.ts`,
  `sprite-resolver.ts`), with glyph fallback for entities without a sprite.

## Sprite Pack Lookup

External sprite packs can provide exact sprites, ordered tag fallback rules,
weighted terrain variants, terrain material colors, and plain base sprites.
Chromakeyed sprites can also generate tinted variants from material, terrain,
race, and class color sources. Entity sprite lookup uses this priority:

1. Hand-authored exact key, such as `helmet-iron`.
2. First matching `spriteRules` entry where `base` equals the renderable
   `spriteKey` and every rule tag is present in `spriteTags`.
3. Generated chromakey exact key, such as a generated `helmet-iron`.
4. Base sprite key, such as `helmet`.
5. Glyph sprite key, such as `^`.
6. Procedural glyph drawing.

Generated chromakey keys are intentionally below rules so a tintable base sprite
does not hide a more specific tag fallback. Hand-authored exact keys remain the
highest-priority override. If a hand-authored exact key is itself chromakeyed,
the renderer can use its generated tinted variant before falling back to the raw
exact sprite.

Chromakey variants are generated **lazily on first lookup** rather than
eagerly at pack load time. `loadSpritePack` records each chromakey-eligible
base sprite plus the registered tint colors; `ensureTintedSprite`
(in `sprite-loader.ts`) colorizes and caches a `${baseKey}-${tintId}` canvas
the first time the resolver, tile renderer, or sprite-URL helper requests it.
This avoids materializing the full chromakey × tint cartesian product at
startup and keeps the first-paint stall bounded by the entities actually on
screen.

`spriteRules` entries are ordered data, so authors can intentionally choose
whether `helmet-material.metal` or `helmet-armor.heavy` wins when both tags are
present. Rule sprites use the same descriptor shape as normal `sprites` entries:

```jsonc
{
  "spriteRules": [
    {
      "base": "helmet",
      "tags": ["material.metal"],
      "sprite": { "type": "atlas", "atlas": "items", "index": 163 }
    },
    {
      "base": "helmet",
      "tags": ["armor.heavy"],
      "sprite": { "type": "atlas", "atlas": "items", "index": 164 }
    }
  ]
}
```

Rules match final item tags from `effectiveItemTags(baseType, material)`, not
material compatibility tags. This keeps rendering tied to what the finished item
is, not the fabrication rules that made the pair legal.

Actor sprites use the same chromakey tint mechanism. Classed actors use their
class color, while classless actors use their race color. The display foreground
color follows the same class-over-race precedence unless a creature template
provides an explicit override.

Terrain tiles carry `tileId` and `visualSeed` in the map grid. `tileId` is a
registered string (e.g. `'flagstone_floor'`, `'basalt_wall'`). Gameplay
properties (`passable`, `blocksSight`, `movementCost`) and visual properties
(`tint`, `darkTint`, `glyph`, `sprite`) are read from the tile registry
via `getTileDef(tile.tileId)`. `visualSeed` picks a stable weighted variant
so a floor crack does not reshuffle between renders or after loading a save.
Sprite packs configure this with `terrainVariants`:

```jsonc
{
  "sprites": {
    "floor": { "type": "atlas", "atlas": "kenney", "index": 0, "materialChromakey": true },
    "floor-stones": { "type": "atlas", "atlas": "kenney", "index": 56, "materialChromakey": true },
    "floor-cracked": { "type": "atlas", "atlas": "kenney", "index": 312, "materialChromakey": true }
  },
  "terrainVariants": {
    "floor": [
      { "spriteKey": "floor", "weight": 80 },
      { "spriteKey": "floor-stones", "weight": 10 },
      { "spriteKey": "floor-cracked", "weight": 10 }
    ]
  }
}
```

Tile tints for chromakey come from the tile def's `tint` field. Tile ids are
registered in `src/content/tiles.ts` and themes choose which ids to place, so
renderer code does not change when a theme uses different tiles.

### Autotile (Sprite Pack Layer)

Sprites can declare an `autotile` block that makes them connect visually
to adjacent tiles. This is a **sprite-pack data feature**, not a tile
property — swapping a plain pack for an autotile-capable pack requires
zero code changes.

See the [Sprite Pack Authoring Guide](sprite-pack-authoring.md)
for schema details, mask reference tables, and the 9-tile tileset mapping.

**Lookup order during rendering:**
1. Resolve terrain sprite key (including weighted `terrainVariants` pick).
2. If the key has autotile data → resolver computes 4-bit Wang mask from
   neighbour sprite keys (N=1, E=2, S=4, W=8) and returns the variant.
3. If the variant is a transform ref → apply flipX → flipY → rotate at
   draw time.
4. Otherwise, fall through to the normal `resolveSpriteKey` path.

**Key files:**
- `src/rendering/autotile-resolver.ts` — mask computation + variant selection
- `src/rendering/sprite-loader.ts` — autotile config parsing, family/reference
  validation, variant pre-loading
- `src/rendering/tile-renderer.ts` — `drawSpriteWithTransform` helper, resolver
  integration in `drawTileSprite`

The ASCII renderer does not invoke the autotile path.

**Void tile and the autotile boundary:** the `void` tile (placed by the
`trim_to_floor` generator step outside a cavern's dilated envelope) has
no sprite-pack entry and belongs to no autotile family. As a result,
wall cells adjacent to void compute their connection mask with the
corresponding bit dropped — the cavern's outer wall renders its outer
edge cleanly instead of bleeding into hidden wall mass on the
unexplored side. The renderer's fallback path for missing sprite keys
draws a black background with the empty glyph, so void tiles render as
solid black.

### Toggle Mechanism

`Game` holds both renderer instances and swaps the active reference on
F5 (both share the same canvas and identical viewport dimensions):

```text
Game.asciiRenderer  ──┐
                      ├─→ Game.renderer (active)
Game.tileRenderer   ──┘
```

The renderer choice is part of the session settings stored with each save
([save-load.md](save-load.md)).

## Floating Panels

The canvas draws the map only. All other UI (status, inventory, message log,
menus, settings) is Preact HTML in the `#ui-root` overlay, a fixed
`pointer-events: none` layer; each `FloatingPanel` sets `pointer-events: auto`
so clicks in the gaps reach the canvas. The overlay is identical in ASCII and
tile mode. Rationale: [../decisions.md](../decisions.md).

Code: `src/ui/panel-manager.ts`, `src/ui/components/FloatingPanel.tsx`,
`src/ui/components/HudStrip.tsx`, `src/ui/panel-keys.ts`.

- **State:** `panels` is a `Signal<Record<string, PanelState>>` (`x`, `y`, `w`,
  `h`, `open`, `collapsed`, `zIndex`, `bgOpacity`). Static panels (`character`,
  `inventory`, `message-log`, `minimap`, `encyclopedia`, `launcher`, and the
  dev-only `devtools` and `power-budget`) have defaults in `DEFAULT_PANELS`.
  Dynamic panels (`inspect:<entityId>`, `item:<entityId>`) are created by
  `openDynamicPanel` and removed by `closeDynamicPanel` / `closeAllDynamic`.
- **Behavior:** panels drag by the title bar, resize from edges and corner,
  collapse, close, and have a per-panel background opacity slider. Dragging snaps
  (`src/ui/snap.ts`) and is clamped so the title bar stays in the viewport
  above the HUD strip; `initPanelManager` re-clamps on window resize.
- **Stacking:** `bringToFront` renumbers the `zIndex` values so the focused
  panel is highest.
- **Persistence:** the layout of static panels (not `devtools`) travels with the
  save through `SessionSettings.panelLayout` (`src/persistence/settings.ts`).
  Dynamic panels are not saved.
- **Keys:** `panel-keys.ts` toggles panels from `window` keydown, separate from
  game input: `c` character, `e` encyclopedia, `i` inventory, `l` message log,
  `m` minimap, and in dev builds `b` power budget. The handler ignores input
  while a screen is open, outside the `playing` state, while typing in a field,
  and for Ctrl/Alt/Meta chords (`isIgnoredKey` in `src/ui/input.ts`, shared with
  the game's own key handler).
- **HUD strip:** `HudStrip.tsx` is the always-visible, non-closable bar at the
  bottom (HP, MP, depth, level, XP, gold, turn, game time). It renders from the
  `playerStatus` signal, which `registerUiSyncListeners` refreshes on each
  `TickCompleted` event ([architecture.md](architecture.md)).
- **Accessibility:** each panel has `role="dialog"` and an `aria-label`.
