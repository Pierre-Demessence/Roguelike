# Plan: Panel Improvements (Equipment, Zoom, Snap)

## Summary

Four improvements to the floating panel system:

1. **Move equipment to Character panel** — paper-doll grid moves from Inventory
   into the renamed Character panel (was Status), displayed to the left of the
   stats. Inventory keeps only backpack items.
2. **Simplify HP/MP in Character panel** — remove the HP/MP bars (already in
   HudStrip). Keep HP/MP as simple text values (e.g., "HP 25/25") alongside
   the other stats. Keep Depth as text.
3. **Rename Status → Character** — panel id becomes `character`, keyboard
   shortcut stays `c`, title becomes "Character (c)".
4. **Panel zoom (CSS transform: scale)** — +/- buttons on each panel to
   scale content between 0.75x and 1.5x.
5. **Edge snapping** — panels magnetize to screen edges and other panel edges
   while dragging (~10px threshold), but can be overridden by continuing to
   drag past the snap point.

## Requirements (EARS)

- WHEN the Character panel is open, THE SYSTEM SHALL display the paper-doll
  equipment grid to the left of the attribute/defense stats.
- THE SYSTEM SHALL display HP and MP as simple text values (not bars) in the
  Character panel, since bars are already shown in the HUD strip.
- THE SYSTEM SHALL display Depth as a text value in the Character panel.
- THE SYSTEM SHALL use the panel id `character` (was `status`), keyboard
  shortcut `c`, and title "Character (c)".
- WHEN the Inventory panel is open, THE SYSTEM SHALL display only backpack
  items (no equipment grid).
- WHEN the player clicks the + zoom button on a panel, THE SYSTEM SHALL
  increase the content scale by 0.05 (max 1.5x).
- WHEN the player clicks the − zoom button on a panel, THE SYSTEM SHALL
  decrease the content scale by 0.05 (min 0.75x).
- THE SYSTEM SHALL persist the zoom level per panel in localStorage.
- WHEN the player drags a panel within ~10px of a screen edge or another
  panel's edge, THE SYSTEM SHALL snap the panel to that edge.
- WHEN the player continues dragging past the snap point, THE SYSTEM SHALL
  release the snap and allow free positioning.
- WHEN multiple snap targets are within range, THE SYSTEM SHALL snap to the
  nearest one.

## Decisions

| Decision | Rationale |
|----------|-----------|
| CSS `transform: scale()` for zoom | Uniform scaling for all content (text, icons, images); single CSS property; easy to persist |
| Scale applied to `.fp-content` only | Title bar stays at 1x for consistent UX; zoom affects only the panel body. `translate()` lives on the outer `.floating-panel`; `scale()` on the inner `.fp-content` — no transform interaction. |
| Equipment left of stats in Character | Natural left-to-right reading: character appearance → character numbers |
| Rename Status → Character | Better describes the panel's purpose (character sheet) |
| Keep HP/MP as text, remove bars | Bars live in HudStrip; text values provide detail without duplication |
| DnD logic moves to shared component | Equipment DnD code (EquipCell, helpers) extracted to `equipment-grid.tsx`; both panels import shared types to enable cross-panel drag. Inventory panel retains `InvSlot` for backpack items. |
| Snap threshold: 10px | Feels responsive without being annoying; industry standard |
| Snap-then-override via hysteresis | Once snapped, user must drag 15px past snap point to break free (prevents jittery on/off) |
| No dedicated "snap enabled" toggle | Simplicity; override is natural via drag force |

## Phases

### Phase 1: Move equipment to Character panel, simplify HP/MP, rename

- [x] **Migration first**: in `panel-manager.ts` `loadLayout()`, add migration
      BEFORE type-checking: if parsed object has `'status'` key but no
      `'character'`, rename the key. This must be the first code change.
- [x] Move `EquipCell`, `ItemIcon`, `activeDragSlot`, `DragData`,
      `encodeDrag`, `decodeDrag` helpers from `InventoryPanel.tsx` into a
      shared file `src/ui/components/equipment-grid.tsx`.
      Exports: `EquipmentGrid`, `EquipCell`, `ItemIcon`, `activeDragSlot`,
      `DragData`, `encodeDrag`, `decodeDrag`.
- [x] Create an `EquipmentGrid` component that renders the paper-doll grid
      (same markup as current InventoryPanel equipment section, preserving
      `.equip-grid` CSS grid-template-areas).
      Slot → gridArea mapping: head→"head", mainHand→"mh", body→"body",
      offHand→"oh", feet→"feet".
- [x] Rename `StatusPanel.tsx` → `CharacterPanel.tsx`:
      - Change panel id from `'status'` to `'character'`
      - Title: "Character (c)"
      - Import and render `EquipmentGrid` to the left of the stats
      - Replace HP/MP `StatBar` bars with simple text rows (e.g., "HP 25/25")
      - Remove unused `StatBar` / `AttrRow` if no longer needed
      - Keep Depth as a text row
      - Layout: flex row — equipment grid (left, fixed 150px) + stats
        (right, flex: 1, overflow-y: auto), gap: 0.8rem
      - Default panel width: **390px** (up from 230)
- [x] Update `panel-manager.ts`:
      - Change `PanelId` type: `'status'` → `'character'`
      - Update `DEFAULT_PANELS`: key `character`, w: 390, h: 320,
        x: `innerWidth - 400`, y: 8
- [x] Update `panel-keys.ts`: map `c` → `'character'`
- [x] Update `App.tsx`: import `CharacterPanel` instead of `StatusPanel`
- [x] Update `InventoryPanel.tsx`:
      - Remove all equipment-related code (EquipCell, equip grid, DnD helpers)
      - Keep only: inventory heading, inv-container, InvSlot list
      - Reduce default panel height to **200px** (from 300)
- [x] Update CSS:
      ```css
      .character-panel {
        display: flex;
        gap: 0.8rem;
      }
      .character-panel__equipment {
        flex-shrink: 0;
        width: 150px; /* 3× 40px + gaps + padding */
      }
      .character-panel__stats {
        flex: 1;
        overflow-y: auto;
        min-width: 100px;
      }
      ```
- [x] Verify DnD (explicit test cases):
      - Drag item from Inventory panel → EquipCell in Character panel
      - Drag equipped item from Character panel → Inventory panel
      - Verify correct actions dispatched (equipToSlot, unequip, reorderInventory)
      - Test with panels at different positions

### Phase 2: Panel zoom (CSS transform: scale) — REMOVED

> **Post-implementation decision:** Zoom was implemented but removed after
> user testing. CSS `transform: scale()` distorted content; font-size scaling
> had localStorage hydration issues. The `scale` property was removed from
> `PanelState`, all zoom UI was stripped, and font sizes were globally bumped
> to a 0.9rem minimum instead.

- [x] ~~Add `scale` property to `PanelState`~~ — removed
- [x] ~~Add +/− zoom buttons~~ — removed
- [x] ~~Apply `transform: scale()`~~ — removed
- [x] ~~Persist scale in localStorage~~ — removed
- [x] ~~Style zoom buttons~~ — removed
- [x] ~~Update `resetLayout()` to reset scale~~ — removed

### Phase 3: Edge snapping

- [x] Create snap calculation utility (`src/ui/snap.ts`):
      - `computeSnap(panelRect, allPanelRects, viewportSize, threshold)` →
        `{ x: number, y: number, snappedX: boolean, snappedY: boolean }`
      - Check: left edge → viewport left, right edge → viewport right,
        top edge → viewport top, bottom edge → viewport bottom
      - Check: each edge → each other panel's edges (left↔right, top↔bottom,
        left↔left, right↔right, etc.)
      - Return nearest snap position for each axis independently
- [x] Integrate snap into `FloatingPanel.tsx` drag logic:
      - During `onTitlePointerMove`, compute snap position from raw
        drag coordinates
      - Use snapped position for CSS transform (visual feedback)
      - Track `snapped` state to implement hysteresis (15px breakaway)
- [x] On `onTitlePointerUp`, commit snapped position to panel state
- [x] Visual feedback: optional subtle guide line or glow when snapped
      (stretch goal — may skip for v1)

### Phase 4: Polish + docs

- [x] Verify all DnD interactions across the panel split:
      - Drag item Inventory → Character EquipCell
      - Drag equipped item Character → Inventory
      - Test with panels at different zoom levels and positions
- [x] Test zoom at extremes (0.75x, 1.5x) with all panel types
- [x] Test zoom while panel is snapped: verify snap remains valid
- [x] Test snap with 3+ panels at various zoom levels
- [x] Verify hysteresis (15px breakaway) works at all zoom levels
- [x] Update docs (features.md, codebase.md, architecture.md)
- [x] Update welcome message if any keybindings changed

## Risks

| Risk | Mitigation |
|------|------------|
| Cross-panel DnD (inventory → equipment in different panel) | HTML5 DnD works across any DOM elements; both panels share the same DnD data format |
| Panel id rename (status → character) breaks localStorage | Migration logic in loadLayout maps old key to new; graceful fallback |
| Zoom breaks layout at extremes | Clamp to 0.75–1.5x; test paper-doll grid, inventory list, and message log at both extremes |
| Snap jitter during fast drags | Hysteresis (15px breakaway) prevents oscillation |
| Snap performance with many panels | Only 3 panels currently; O(n) edge checks are trivial |
| Equipment grid sizing in Character panel | Use CSS grid with fixed slot sizes (150px); flex row with equipment fixed-width, stats flex-grow |
| Snap + zoom interaction | Scale lives on `.fp-content` only; panel outer dimensions unchanged, so snap calculations unaffected |
