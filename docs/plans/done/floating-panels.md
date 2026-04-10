# Plan: Floating UI Panel System

## Summary

Replace the fixed sidebar layout with a floating, draggable, resizable panel system.
Every gameplay UI surface (status, inventory, equipment, future panels) becomes a
`FloatingPanel` that the player can move, resize, collapse, close, reopen, and
adjust background transparency on. A compact always-visible HUD strip replaces the
on-canvas message log for critical info (HP/MP).

Mobile is explicitly out of scope — this is a desktop-only game.

## Requirements (EARS)

- THE SYSTEM SHALL render all gameplay panels as independently movable,
  resizable floating windows over or beside the game canvas.
- WHEN the player drags a panel's title bar, THE SYSTEM SHALL reposition
  the panel to follow the pointer.
- WHEN the player drags a panel's edge or corner, THE SYSTEM SHALL resize
  the panel within configured min/max bounds.
- WHEN the player clicks a panel's close button, THE SYSTEM SHALL hide the
  panel. WHEN the player presses the panel's keyboard shortcut or reopens
  it from a menu, THE SYSTEM SHALL show it again at its last position.
- WHEN the player clicks anywhere on a panel, THE SYSTEM SHALL bring it to
  front (highest z-index).
- WHEN the player adjusts a panel's transparency slider, THE SYSTEM SHALL
  change only the panel background opacity (not text/content).
- THE SYSTEM SHALL persist panel layout (position, size, visibility,
  opacity, z-order) to localStorage and restore it on load.
- THE SYSTEM SHALL provide a "Reset Layout" action that restores default
  panel positions and visibility.
- THE SYSTEM SHALL always display a compact HUD strip (HP/MP at minimum)
  that cannot be closed.
- WHEN a panel is collapsed, THE SYSTEM SHALL show only the title bar.

## Decisions

| Decision | Rationale |
|----------|-----------|
| Custom FloatingPanel component (no library) | Keeps zero-dependency ethos; Preact + Signals makes this straightforward |
| Pointer Events API (not HTML5 DnD) | Pointer events give sub-pixel control, work for both drag-to-move and resize; HTML5 DnD is wrong tool for window management |
| Background-only transparency | Full-panel opacity makes text unreadable; background rgba is the right approach |
| Canvas takes full viewport | Panels overlay via `position: fixed` or `position: absolute` on a panel layer |
| HUD strip replaces on-canvas log | On-canvas `renderLog()` removed from BaseRenderer. HUD strip shows HP/MP/depth. Message log becomes a floating panel (future plan, or included here as stretch). |
| Panel state in separate `panel-manager.ts` | Keeps `store.ts` focused on game state; panel layout is UI-only concern |
| Separate keyboard handler for UI actions | `panel-keys.ts` handles panel toggles independently from `input.ts` game actions; avoids coupling UI state changes to game action pipeline |
| Z-index ranges: panels 1–9, overlays 10+ | Current overlays use `z-index: 10`. Panels stay below. `nextZIndex` counter resets when it hits 9 (re-normalize all panels). |
| No snapping/docking in v1 | Complexity not justified yet; can add later |
| Terminal aesthetic for panel chrome | Title bars use monospace uppercase text, thin borders, dark backgrounds — no OS-window look |
| Debounce localStorage writes (500ms) | Avoid 60 writes/sec during drag. Use debounced effect. |
| CSS transform for live drag feedback | Signal update only on drag end to avoid re-rendering content during drag |

## Data Model

```typescript
type PanelId = 'status' | 'inventory' | 'combat-log' | /* future panels */ string;

interface PanelState {
  x: number;           // px from left
  y: number;           // px from top
  w: number;           // px width
  h: number;           // px height
  open: boolean;       // visible
  collapsed: boolean;  // only title bar shown
  zIndex: number;      // stacking order
  bgOpacity: number;   // 0.2–1.0, background only
}

// Stored per-panel in a Signal<Record<PanelId, PanelState>>
// Serialized to localStorage under key 'roguelike-panel-layout'
// On load: try/catch JSON parse, fallback to defaults on failure
// On save: debounce 500ms, try/catch quota exceeded
```

### Panel State Transitions

```
Closed ──(toggle/shortcut)──► Open (at last saved position; fallback to default)
Open ──(collapse btn)──► Collapsed (title bar only, content hidden)
Collapsed ──(collapse btn)──► Open (restore full size)
Open ──(close btn/shortcut)──► Closed (position saved in state)
```

### Click-Through Prevention

- `#ui-root` (panel layer) sits above canvas with `pointer-events: none`
- Each `FloatingPanel` div has `pointer-events: auto` — captures events
- Areas between panels pass through to canvas
- Game keyboard handler (`input.ts`) listens on `window` for `keydown` —
  unaffected by pointer layering
- Panel keyboard handler (`panel-keys.ts`) also on `window`, checks
  `gameState === 'playing'` and no overlay active before toggling

## Component Design

```
FloatingPanel ({ id, title, minW, minH, maxW?, maxH?, closable?, children })
├─ Title bar
│   ├─ Title text (drag handle)
│   ├─ Opacity slider (small, inline)
│   ├─ Collapse toggle (▼/▲)
│   └─ Close button (×) — hidden if closable=false
├─ Content area ({ children }) — hidden when collapsed
└─ Resize handles (right edge, bottom edge, bottom-right corner)
```

```
PanelManager (store)
├─ panels: Signal<Record<PanelId, PanelState>>
├─ nextZIndex: number (incrementing counter)
├─ bringToFront(id: PanelId): void
├─ updatePanel(id: PanelId, partial: Partial<PanelState>): void
├─ togglePanel(id: PanelId): void
├─ resetLayout(): void
├─ loadLayout(): void  // from localStorage
├─ saveLayout(): void  // to localStorage
```

## Keyboard Shortcuts

| Key | Panel |
|-----|-------|
| `I` | Inventory |
| `C` | Character / Status |
| Future: `K` | Skills |
| Future: `M` | Map |
| Future: `L` | Combat Log |

These toggle visibility. Handler uses `event.key` (lowercase by default
unless Shift held). Case strategy: check lowercase `event.key` for all
panel shortcuts.

**Conflict analysis** against `input.ts` KEY_MAP:

- `i` — unmapped ✓
- `c` — unmapped ✓
- `m` — unmapped ✓
- `k` — MAPPED to move-up (vi-key) ✗ → use `K` (Shift+k) for future skills panel
- `l` — MAPPED to move-right (vi-key) ✗ → use backtick for combat log
- `Tab` — browser default (focus cycle) → needs `preventDefault()`, risky for a11y;
  prefer backtick `` ` `` instead

**Final safe set**: `i` (inventory), `c` (character), `m` (minimap),
`` ` `` (combat log). Future: `K` (shift+k) for skills.

## Phases

### Phase 1: FloatingPanel component + PanelManager store

Core infrastructure — no existing panels migrated yet.

- [x] Create `src/ui/panel-manager.ts` with `PanelState`, `PanelId`, defaults map,
      signals, CRUD functions, debounced localStorage persistence (500ms),
      error-safe `loadLayout()` with try/catch + fallback to defaults
- [x] Create `src/ui/components/FloatingPanel.tsx` — generic wrapper with:
      - Title bar drag (pointer events, CSS transform during drag, signal update on pointerup)
      - Edge/corner resize handles (min/max size enforcement via props)
      - Collapse toggle, close button, background opacity slider
      - Z-ordering on pointerdown (bringToFront), nextZIndex resets at 9
      - `pointer-events: auto` on panel, parent layer uses `pointer-events: none`
- [x] Add floating panel CSS to `style.css` (terminal aesthetic: monospace title,
      thin borders, dark backgrounds, resize cursors)
- [x] Validate: HTML5 DnD (inventory items) coexists with Pointer Events (panel
      drag/resize) — DnD targets content area, pointer events target title bar +
      resize handles only; no overlap
- [x] Clamp logic: on load and on window resize, ensure title bar is always
      within viewport bounds (panel body may extend off-screen)

### Phase 2: Layout migration — canvas goes full-width

Remove the sidebar layout; canvas fills viewport; panels overlay.

- [x] Change `index.html` layout: remove flex sidebar model, `#ui-root` becomes
      an absolute/fixed overlay layer
- [x] Remove `SIDEBAR_PX` from `BaseRenderer` — viewport uses full `window.innerWidth`
- [x] Update `style.css`: remove `.status-panel` fixed-width sidebar styles
- [x] Ensure canvas resize handles the full viewport correctly

### Phase 3: Migrate StatusPanel to FloatingPanel

- [x] Wrap `StatusPanel` content in `<FloatingPanel id="status" title="Status" ...>`
- [x] Set default position (top-right corner) and default size
- [x] Register `'status'` in panel-manager with default state
- [x] Wire `C` key to toggle status panel
- [x] Remove old `.status-panel` sidebar CSS

### Phase 4: Migrate InventoryPanel to FloatingPanel

- [x] Wrap `InventoryPanel` content in `<FloatingPanel id="inventory" title="Inventory" ...>`
- [x] Set default position (right side, below status) and default size
- [x] Register `'inventory'` in panel-manager with default state
- [x] Wire `I` key to toggle inventory panel
- [x] Verify drag-and-drop still works inside the floating panel (pointer event
      conflict check)
- [x] Remove old `.inventory-panel` sidebar-dependent styles

### Phase 5: Compact HUD strip + message log disposition

Always-visible, non-closable HP/MP/Depth display. Message log moves off-canvas.

- [x] Create `src/ui/components/HudStrip.tsx` — thin fixed bar at bottom of viewport
- [x] Show HP bar, MP bar, depth — minimal footprint (~28px height)
- [x] Style as semi-transparent fixed bar (not a FloatingPanel), `pointer-events: auto`
- [x] Remove `renderLog()` and `fixedBottomPx` from `BaseRenderer` — canvas no
      longer reserves space for on-canvas log
- [x] Create a `MessageLogPanel` as a FloatingPanel (default: bottom-left, open by
      default, collapsible) — renders the last N messages from the existing
      `MessageLog` class via `logMessages` signal synced from engine
- [x] Register `'message-log'` in panel-manager with default state

### Phase 6: App.tsx integration + keyboard shortcuts

- [x] Update `App.tsx` to render all panels inside `#ui-root` (which becomes the
      `pointer-events: none` panel layer)
- [x] Create `src/ui/panel-keys.ts` — separate keyboard handler for UI panel toggles:
      - Listens on `window` for `keydown`
      - Only fires when `gameState.value === 'playing'` and `topScreen.value === null`
      - Maps: `i` → toggle inventory, `c` → toggle status, `` ` `` → toggle message log
      - Calls `panelManager.togglePanel(id)`
- [x] Wire `panel-keys.ts` listener in `main.tsx` alongside engine keyboard handler
- [x] Add "Reset Layout" button to pause menu (calls `panelManager.resetLayout()`)
- [x] Ensure overlay screens (z-index 10+) render above all panels (z-index 1–9)
- [x] Panels are NOT interactive (no drag/resize) when an overlay screen is active
- [x] Test panel z-ordering, drag, resize, collapse, close, reopen, opacity

### Phase 7: Polish + cleanup

- [x] Verify localStorage persistence across page reloads
- [x] Test edge cases: title-bar clamp on window resize, min-size enforcement,
      rapid drag, corrupted localStorage recovery
- [x] Verify InventoryPanel DnD still works correctly inside FloatingPanel wrapper
- [x] Remove all dead sidebar code and CSS (`.sidebar`, `SIDEBAR_PX`, etc.)
- [x] Update docs (features.md, codebase.md, architecture.md)
- [x] Add ARIA `role="dialog"` and `aria-label` to FloatingPanel title bars

## Risks

| Risk | Mitigation |
|------|------------|
| Canvas click-through: clicks on panels also hitting canvas input handler | Panel DOM layer has higher z-index; input handler checks event target |
| Drag-and-drop inside floating panels conflicts with panel drag | Panel drag only on title bar; content area drag events are separate |
| Performance during resize/drag | Only update CSS transform during drag, batch signal writes |
| Panels overlapping game content | Default layout positions panels at edges; transparency helps |
| Many panels open = visual clutter | Sensible defaults: only 2-3 open by default, rest closed |

## Implementation Notes (from peer review)

- **Phases 3 & 4 can run in parallel** (StatusPanel and InventoryPanel migrations are independent)
- **Phase 5 can start once Phase 2 is done** (doesn't depend on 3 or 4)
- **No mobile support** — explicitly out of scope; no touch event handling
- **Pointer Events browser support** — supported in all modern browsers; no IE11 target

## Future Extensions (not in this plan)

- Snap-to-edge and snap-to-grid docking
- Panel tabs (group multiple panels into one tabbed container)
- Layout presets ("Combat", "Exploration", "Trading")
- Minimap panel, spell list panel, skills panel (separate feature plans)
- Right-click context menu on panel title bar (reset position, lock, etc.)
- Screen reader improvements beyond basic ARIA labels
