# Plan: Add Minimap

## Summary

Add a draggable FloatingPanel minimap showing the full dungeon. A `MinimapRenderer` class draws explored/visible tiles, entity markers, and viewport bounds onto a `<canvas>` hosted inside a Preact `MinimapPanel` component. The Game class owns the renderer; the panel passes its canvas ref via `EngineActions.setMinimapCanvas()`. Toggled with `M` key and panel launcher button.

## Architecture

**Approach: FloatingPanel wrapping a `<canvas>`** — first-class draggable/resizable/collapsible panel using existing FloatingPanel infrastructure. Rendering logic stays in the game layer (`MinimapRenderer`), bridged by a `setMinimapCanvas` callback in `EngineActions`.

**Bridge pattern**: MinimapPanel mounts → grabs canvas ref → calls `actions.setMinimapCanvas(canvas)`. Game creates/updates `MinimapRenderer` with that canvas. On unmount or panel close → `setMinimapCanvas(null)`. Game's render flow calls `minimap?.render()` each turn — null canvas = no-op.

**Zoom-to-fit**: `cellSize` auto-computed from `floor(min(panelW/mapW, panelH/mapH))`, clamped ≥1. Full map always visible. Architecture stores `offsetX/offsetY/cellSize` fields for future V2 pan/zoom.

## Checklist

### Phase 1: Core Minimap Renderer

- [ ] Add `MINIMAP_CELL_SIZE = 4` constant in `src/config/constants.ts`
- [ ] Create `src/rendering/minimap-renderer.ts` — `MinimapRenderer` class
  - `setCanvas(canvas | null)` — swap canvas at runtime
  - `updateSize(panelW, panelH, mapW, mapH)` — compute `cellSize`, set canvas dimensions, center map
  - `render(map, world, playerId, camera)` — draw tiles (explored/visible colors from `COLORS`), entity dots (player=green, enemies=red, items=cyan), viewport rect outline
  - Fields: `offsetX/offsetY` (future pan, default 0), `cellSize` (computed)
- [ ] Export `MinimapRenderer` from `src/rendering/index.ts`

### Phase 2: Panel Integration

- [ ] Extend `PanelId` in `src/ui/panel-manager.ts` — add `'minimap'` to union + `DEFAULT_PANELS` entry (bottom-right, open by default)
- [ ] Create `src/ui/panels/MinimapPanel.tsx` — Preact component wrapping `FloatingPanel id="minimap"` with `<canvas ref>`, calls `actions.setMinimapCanvas()` on mount/unmount
- [ ] Add `setMinimapCanvas` to `EngineActions` in `src/ui/UIContext.ts`
- [ ] Wire into `Game` class (`src/game/game.ts`):
  - `private minimap: MinimapRenderer | null`
  - Implement `setMinimapCanvas(canvas)` — create/destroy renderer
  - Call `minimap?.render()` in `requestRender()` and after `runSystems()`
  - Call `minimap?.updateSize()` on level transitions
  - Add to `getActions()` return object
- [ ] Render `<MinimapPanel />` in `src/ui/App.tsx`

### Phase 3: Toggle & Launcher

- [ ] Add `m: 'minimap'` keybind in `src/ui/panel-keys.ts`
- [ ] Add 🗺️ Map button in `src/ui/panels/PanelLauncher.tsx`

### Phase 4: Tests & Docs

- [ ] Unit tests in `src/rendering/minimap-renderer.test.ts`
- [ ] Update `docs/features.md` with minimap entry
- [ ] Move this plan to `docs/plans/done/`

## Files

| File | Change |
|---|---|
| `src/rendering/minimap-renderer.ts` | **NEW** — core rendering class |
| `src/rendering/base-renderer.ts` | Reuse `COLORS` palette, `CameraInfo` type |
| `src/rendering/index.ts` | Re-export `MinimapRenderer` |
| `src/config/constants.ts` | Add `MINIMAP_CELL_SIZE` |
| `src/ui/panel-manager.ts` | Extend `PanelId`, add default layout |
| `src/ui/panels/MinimapPanel.tsx` | **NEW** — Preact panel with canvas |
| `src/ui/UIContext.ts` | Add `setMinimapCanvas` to `EngineActions` |
| `src/ui/App.tsx` | Render `MinimapPanel` |
| `src/ui/panel-keys.ts` | `m` keybind |
| `src/ui/panels/PanelLauncher.tsx` | Launcher button |
| `src/game/game.ts` | Own MinimapRenderer, wire into render loop |

## Verification

1. `npm run build` — compiles without errors
2. `npm test` — existing + new minimap tests pass
3. Manual: minimap panel visible bottom-right showing explored dungeon tiles
4. Manual: drag/resize/collapse minimap like other panels
5. Manual: player movement updates viewport rect and reveals new tiles
6. Manual: descend stairs → minimap resets for new level
7. Manual: `M` key and 🗺️ launcher button toggle minimap
8. Manual: close and reopen → canvas rebinds correctly
9. Manual: works in both ASCII and Tile renderer modes

## Decisions

- **FloatingPanel** — draggable/resizable/collapsible, consistent with existing UI
- **Zoom-to-fit** — `cellSize` auto-scales; architecture ready for V2 manual pan/zoom
- **Canvas bridge via EngineActions** — Game owns rendering, UI owns DOM element
- **Only visible enemies/items** — fog-of-war preserved
- **Renderer-agnostic** — reads GameMap + World directly
- **No click-to-navigate** — deferred to follow-up

## Future (V2)

- **Pan/zoom**: scroll-wheel adjusts cellSize (1–8px), drag-to-pan adjusts offsetX/offsetY, "center on player" button
- **Click-to-navigate**: click minimap to move player toward location
- **Performance**: dirty-rect optimization if maps grow to 200×200+
