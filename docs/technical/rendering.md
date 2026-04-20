# Rendering & UI

## Renderer Architecture

The renderer uses a **Template Method** pattern with an abstract base class
and two concrete implementations.

### Class Hierarchy

```
BaseRenderer (abstract)  — src/rendering/base-renderer.ts
├── AsciiRenderer         — src/rendering/ascii-renderer.ts
└── TileRenderer          — src/rendering/tile-renderer.ts
```

- **`BaseRenderer`**: Shared logic — canvas init, viewport sizing (full viewport),
  `render()` orchestrator. Declares abstract `clear()`,
  `renderMap()`, `renderEntities()`.
- **`AsciiRenderer`**: Monospace glyphs with character-centering offsets.
- **`TileRenderer`**: Pre-rendered sprites via `tiles.ts`, with glyph fallback
  for entities without a sprite.

### Toggle Mechanism

The engine holds both renderer instances and swaps the active reference on
F5 (both share the same canvas and identical viewport dimensions):

```
engine.asciiRenderer  ──┐
                        ├─→ engine.renderer (active)
engine.tileRenderer   ──┘
```

## UI Layer Strategy

**Decision: Canvas for game world, HTML/CSS floating panels for interactive UI.**

The canvas handles the game map viewport (full viewport width/height). All UI
surfaces — status, inventory, message log, menus, modals, settings — are
HTML/CSS elements in a `pointer-events: none` overlay layer (`#ui-root`).
Each `FloatingPanel` has `pointer-events: auto` so clicks pass through
gaps to the canvas.

### Floating Panel System

`src/ui/panel-manager.ts` + `src/ui/components/FloatingPanel.tsx`:

- Panels are draggable (Pointer Events on title bar), resizable (edge/corner handles),
  collapsible, closable, with per-panel background opacity control.
- Panel state (x, y, w, h, open, collapsed, zIndex, bgOpacity) stored in a
  `Signal<Record<PanelId, PanelState>>`, persisted to localStorage with 500ms debounce.
- Z-index range: panels 1–9 (re-normalized at max), overlays 10+.
- Keyboard shortcuts: `i` (inventory), `c` (status), `` ` `` (message log) —
  handled in `panel-keys.ts`, separate from game input.
- HUD strip (`HudStrip.tsx`): always-visible, non-closable HP/MP/Depth/Gold/Turn/Time bar at bottom.
  Values come from `playerStatus` signal snapshots populated by `registerUiSyncListeners`
  on `TurnCompleted` events.
- ARIA `role="dialog"` and `aria-label` on each panel for accessibility.

### Rationale

- **No duplication**: UI works identically in ASCII and Tile mode.
- **F5 toggle** only changes how the map renders; UI stays the same.
- **HTML/CSS** is better suited for scrollable lists, hover states, modals,
  focus management, and accessibility than canvas drawing.
- **Full-viewport canvas** gives maximum game view; panels overlay at user-chosen positions.
- Common pattern in browser roguelikes (Brogue CE web, DCSS webtiles).
