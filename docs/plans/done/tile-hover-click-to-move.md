# Plan: Tile Hover Highlight + Mouse Click-to-Move

## Summary

Add mouse interaction to the game canvas: highlight the tile under the cursor,
and click a tile to move the player one step toward it (or attack if enemy-adjacent).
Both features are Short-scale; no multi-turn auto-pathing (that's a separate Mid feature).

## Decisions

- **Hover highlight**: drawn by the renderer as a semi-transparent overlay on the hovered tile
- **Click-to-move**: single-step movement — click any tile, player takes one step toward it
- Movement direction uses greedy `sign(dx), sign(dy)` (same logic as AI `chaseTarget`)
- Clicking an adjacent enemy tile results in a `move` action toward it (triggers melee attack via existing `movePlayer`)
- Clicking the player's own tile → `wait` action
- Clicking unexplored / out-of-bounds tiles → ignored
- Only active when `gameState === 'playing'`
- Hover highlight only on explored tiles (visible = bright overlay, explored-only = dim overlay)
- Canvas mouse listeners added in `main.tsx` alongside existing dragover/drop handlers
- Camera offset exposed from `BaseRenderer` via public getter (needed for pixel→tile conversion)
- Hovered tile stored in a Preact signal in `store.ts` (renderer reads it during draw)
- No new `ActionType` variants — reuses `move` and `wait`

## Coordinate Conversion

Pixel-to-tile formula:
```
tileX = Math.floor(canvasPixelX / cellW) + camX
tileY = Math.floor(canvasPixelY / cellH) + camY
```

Where `canvasPixelX = event.offsetX`, `canvasPixelY = event.offsetY`.
Camera: `camX = playerPos.x - Math.floor(vpW / 2)`, `camY = playerPos.y - Math.floor(vpH / 2)`.

## Data Model Changes

- Add signal `hoveredTile: Signal<{ x: number; y: number } | null>` in `store.ts`
- Add `getCamera(): { camX: number; camY: number; vpW: number; vpH: number; cellW: number; cellH: number }` to `BaseRenderer`
- Add `renderHoverHighlight(map, camX, camY)` to both `AsciiRenderer` and `TileRenderer`

## Phases

- [x] 1. **Store signal**: add `hoveredTile` signal to `store.ts`
- [x] 2. **Camera getter**: expose `getCamera()` on `BaseRenderer` (returns last-used camera + viewport dims)
- [x] 3. **Hover highlight rendering**: `renderHoverHighlight()` in BaseRenderer (shared), called at end of `render()`
- [x] 4. **Canvas mouse listeners** (in `main.tsx`): mousemove, mouseleave, click
- [x] 5. **Engine bridge**: `getCamera()` + `requestRender()` in `EngineActions`
- [x] 6. **Click validation logic**: gameState guard, same-tile→wait, delta→move, drop→ignore
- [x] 7. **Visual polish**: `cursor: crosshair` on canvas
- [x] 8. **Docs + peer review**

## Key Files

- `src/ui/store.ts` — `hoveredTile` signal
- `src/rendering/base-renderer.ts` — `getCamera()`, `renderHoverHighlight()` abstract method
- `src/rendering/tile-renderer.ts` — highlight implementation
- `src/rendering/ascii-renderer.ts` — highlight implementation
- `src/core/engine.ts` — `requestRender()` in `EngineActions`
- `src/main.tsx` — mouse event listeners
- `src/ui/UIContext.tsx` — extend `EngineActions` type if needed
- `src/config/constants.ts` — no changes expected

## Edge Cases

- Window resize: camera/viewport change — hover recalculates on next `mousemove` (no stale state)
- Renderer toggle (F5): both renderers implement `renderHoverHighlight()`, so highlight persists across switch
- Drag-and-drop conflict: `click` fires after `drop` — guard against unintended movement on item drop (check `event.defaultPrevented` or use a drop-cooldown flag)
- Panel overlap: mouse events on floating panels should NOT propagate to canvas (panels have `pointer-events: auto` and stop propagation)

## Non-Goals (Future Work)

- Multi-turn auto-pathing (separate Mid feature in IDEA-BOX)
- A* pathfinding (not needed for single-step; current greedy direction is sufficient)
- Tile info tooltip on hover (separate Short feature in IDEA-BOX)
- Right-click context menu (separate Short feature)

## Status: DONE
