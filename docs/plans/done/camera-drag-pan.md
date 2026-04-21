# Camera drag-pan (look-mode)

Let the player pan the camera with middle-mouse drag to inspect
previously-explored areas. Builds on the newly-shipped
`@pierre/ecs/modules/camera` with its detachable `CameraTargetTag`
follow behavior.

Backlog context: asked 2026-04-21 after shipping `modules/camera`.

## Scope

**In-scope**

- Middle-mouse drag (mousedown+move with `button === 1`) on the canvas
  directly mutates `world.cameras.get(cameraId).x/y` by the inverse of
  the drag delta (drag right → world moves right under cursor → cam.x
  decreases).
- The player retains `CameraTargetTag`. On the **next player tick**,
  `cameraFollowSystem` snaps the camera back to the player naturally
  (no extra code needed — this is how the follow system already works).
- Drag is pixel-accurate (accumulates sub-tile pixels) so short drags
  still feel responsive.
- Middle-click without drag is a no-op (does not advance time, does
  not open context menu).
- Works in `'playing'` state; ignored in menus / targeting / etc.
- Hover tooltip & cursor-hovered-tile tracking continue to work at
  the dragged camera position (the existing `pixelToTile` already
  reads `getCamera()` so it follows camera automatically).

**Out-of-scope (for this change)**

- Zoom, rotation, inertia, momentum, deadzone.
- Clamping camera to map bounds — partial-off-map rendering is fine.
- Dedicated look-mode key, reticle, info panel.
- Keyboard-driven camera panning.
- Advancing time per pan.

## Architectural fix (prerequisite)

Three click handlers in [../../src/main.tsx](../../src/main.tsx) derive
the player position from the camera:

```ts
const playerX = cam.camX + Math.floor(cam.vpW / 2);
const playerY = cam.camY + Math.floor(cam.vpH / 2);
```

This assumes the camera is always centered on the player — a
coincidence of the pre-module implementation. Once the camera can pan
away, these become wrong (click-to-move from a panned camera would
path from the wrong origin).

**Fix:** Replace with `actions.getPlayerPosition()` (already exposed
on `EngineActions`). Three call-sites:

- left-click handler (tile-to-action + auto-path origin)
- `tileToAction()` helper
- right-click / contextmenu handler (context menu origin)

This is a small, correct-regardless-of-drag-pan fix. Landing it in
the same commit because it is inseparable from the feature (cannot
demo drag-pan without breaking click-to-move otherwise).

## Tasks

- [x] Replace the three `cam.camX + vpW/2` / `cam.camY + vpH/2`
      derivations in `src/main.tsx` with `actions.getPlayerPosition()`
      calls.
- [x] Add middle-mouse drag handler to the canvas:
  - [x] `mousedown` (button 1): record starting pixel coords, set
    dragging flag, call `e.preventDefault()` to suppress browser
    middle-click scroll/autoscroll.
  - [x] `mousemove` (while dragging, window-level so drag continues
    outside canvas): compute pixel delta, convert to world-tile delta
    via `cellW`/`cellH` from `getCamera()`, accumulate fractional
    pixels, mutate camera entity via `actions.panCamera`, request
    re-render.
  - [x] `mouseup` (window-level): clear dragging flag.
- [x] Expose `panCamera(dx, dy)` on `EngineActions`; implementation in
      `Game` reads `world.cameraTag` → `world.cameras.get(cameraId)`
      and mutates `x/y`, then calls `requestRender`.
- [x] Context-menu (right-click, button 2) uses a separate event and
      fires on a different button — no interference with middle-drag.
      `preventDefault` on the middle-mouse mousedown also stops the
      browser autoscroll cursor.
- [ ] Manually verify: middle-drag pans; next arrow-key snaps back;
      click-to-move still paths from the player while camera is panned;
      hover tooltip reads the correct tile at panned camera.
- [x] Run `npm test` — 915/915 passing.
- [x] Run `npm run build` — passing.
- [ ] Commit (plan file moved to `done/` in same commit).

## Risks

- Middle-mouse scroll on the canvas: most browsers trigger autoscroll
  on middle-click-down. `preventDefault()` on `mousedown` suppresses it.
- `getCamera()` returns the `CameraInfo` shape computed at last
  render; if the camera mutates between renders, `camX/camY` lag. For
  drag: we mutate + `requestRender` each mousemove, so the lag is ≤1
  frame — fine.
- Touch devices: no middle-mouse button. Out of scope; future work if
  needed.

## Success criteria

- Middle-drag feels natural (1 screen-pixel ≈ 1 tile-unit mapped
  through `cellW/cellH`).
- Camera snaps back on the next player turn automatically via the
  existing follow system (no new code path for that).
- Click-to-move still works correctly with camera panned.
- All tests pass; build passes.
