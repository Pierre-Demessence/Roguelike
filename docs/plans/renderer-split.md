# Renderer Split Plan

Split the monolithic `Renderer` class into an abstract base + two concrete implementations (ASCII / Tile).

## Design

### File Structure

```
src/rendering/
├── base-renderer.ts       # Abstract base with shared logic (~155 lines)
├── ascii-renderer.ts      # ASCII/glyph rendering (~65 lines)
├── tile-renderer.ts       # Sprite rendering (~70 lines)
├── tiles.ts               # Sprite generation (unchanged)
└── index.ts               # Barrel re-export
```

`renderer.ts` is deleted — fully replaced by the three new files.

### Class Hierarchy

```
BaseRenderer (abstract)
├── AsciiRenderer
└── TileRenderer
```

### BaseRenderer (`base-renderer.ts`)

Contains all shared logic (~85% of current code):

- **Constants**: `COLORS` (used by HUD + clear)
- **Fields**: `ctx`, `canvas`, `cellW`, `cellH`, `vpW`, `vpH`, `logLines`, `hudFontSize`, `hudLineH`, `fixedBottomPx`
- **Constructor**: Canvas init, viewport calc, sizing
- **Methods**:
  - `render()` — public orchestrator (clear → map → entities → HUD → log)
  - `calcViewportHeight()` / `sizeCanvas()` — protected shared helpers
  - `renderHud()` / `renderLog()` — private shared HUD rendering
  - `clear()` — abstract (ASCII sets font, tile doesn't)
  - `renderMap()` — abstract (different tile drawing strategies)
  - `renderEntities()` — abstract (different entity drawing strategies)

### AsciiRenderer (`ascii-renderer.ts`)

ASCII-specific code:

- **Constants**: `TILE_GLYPHS`, `tileColor()`
- **Extra fields**: `asciiFontSize`, `asciiCellW`, `asciiCellH`, `asciiCharOffsetX`, `asciiCharOffsetY`
- **Constructor**: Calls `super(canvas)`, then measures monospace font metrics for character centering
- **Implements**: `clear()`, `renderMap()`, `renderEntities()`, private `drawCell()`

### TileRenderer (`tile-renderer.ts`)

Tile/sprite-specific code:

- **Constants**: `TILE_SPRITE_KEYS`
- **Extra fields**: `sprites: SpriteMap`
- **Constructor**: Calls `super(canvas)`, then generates sprites
- **Implements**: `clear()`, `renderMap()`, `renderEntities()`, private `drawTileSprite()`, private `drawEntityFallback()`

### Toggle Mechanism

Engine holds both renderer instances and swaps the active one:

```typescript
private asciiRenderer: AsciiRenderer;
private tileRenderer: TileRenderer;
private renderer: BaseRenderer; // active

toggleRenderer(): void {
  this.renderer = this.renderer === this.asciiRenderer
    ? this.tileRenderer
    : this.asciiRenderer;
}
```

This replaces the current `renderer.toggleMode()` approach — no more mode flag.

### Type Changes

- `TurnContext.renderer` type: `Renderer` → `BaseRenderer`
- `types/system.ts` import: `@/rendering/renderer` → `@/rendering/base-renderer`

## Subtasks

- [x] Create `src/rendering/base-renderer.ts` — abstract base class with shared rendering code
- [x] Create `src/rendering/ascii-renderer.ts` — ASCII concrete implementation
- [x] Create `src/rendering/tile-renderer.ts` — tile/sprite concrete implementation
- [x] Create `src/rendering/index.ts` — barrel re-export
- [x] Delete `src/rendering/renderer.ts`
- [x] Update `src/types/system.ts` — change renderer type to BaseRenderer
- [x] Update `src/core/engine.ts` — hold both renderers, swap on toggle
- [x] Verify: `npx tsc --noEmit` + `npm run build`
- [x] Peer review
- [x] Update docs (codebase.md, architecture.md)
