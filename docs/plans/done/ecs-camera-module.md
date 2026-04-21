# modules/camera — Path-B promotion from roguelike

Promote the roguelike's in-place camera state (`CameraInfo`,
`CameraTargetTag`, center-follow, world↔screen transforms) into a
reusable `@pierre/ecs` module. Backlog entry in
[../roadmap/ecs-module-backlog.md](../roadmap/ecs-module-backlog.md#modulescamera--deferred-promotion-ready).

## Context

Roguelike consumer-#1 evidence (audit 2026-04-21):

- [src/components/tags.ts](../../src/components/tags.ts) — `CameraTargetTag`
- [src/rendering/base-renderer.ts](../../src/rendering/base-renderer.ts) —
  `CameraInfo { camX, camY, cellW, cellH, vpW, vpH }`, `getCamera()`,
  center-on-target follow in `render()`
- [src/main.tsx](../../src/main.tsx) — `pixelToTile` screen-to-world
  transform using `CameraInfo`

No second consumer exists; shipping as **Path-B** (one solid internal
consumer + well-understood external canon: Bevy `Camera2dBundle`, Godot
`Camera2D`, Phaser `Cameras`).

## Scope (minimal)

In-scope:

- `CameraDef` component with `x, y, viewportW, viewportH` (all in
  world-position units — engine-agnostic about tiles vs pixels)
- Pure helpers:
  - `worldToView(wx, wy, cam) → { vx, vy }` (position within the
    viewport, same units as world)
  - `viewToWorld(vx, vy, cam) → { wx, wy }` (inverse)
- `makeFollowCameraSystem({ cameraTag, targetTag })` that reads the
  tagged target's position and writes `CameraDef.x/y` to center on it
- Module README + tests

Out-of-scope (explicitly deferred):

- `zoom` and `rotation` on `CameraDef` — no consumer needs them; add
  later via Path-A when a 2nd consumer requests
- Deadzone / lerp follow — same rationale
- Parallax layers — same rationale
- Scroll clamping (keep camera inside map bounds) — roguelike handles
  this via engine-agnostic rendering (partial visibility is fine);
  re-evaluate if a 2nd consumer demands it
- Pixel-space transform helpers (`cellW`/`cellH` multiplication) —
  stays in `base-renderer.ts` because it is DOM/canvas-specific, not
  a camera concern. Module works in world-position units only.
- Auto-registering the built-in `CameraTargetTag` — games provide
  their own tag so they keep ownership; module takes `targetTag` as
  config.

## Design decisions

**Camera as component, not singleton.** Supports future multi-camera
(splitscreen, picture-in-picture, minimap) without refactoring. Games
that want one camera spawn one entity with `CameraDef` + a distinct
`CameraTag` (their own, or one the module exports).

**Two tags, not one.** `cameraTag` identifies the camera entity (the
observer); `targetTag` identifies what to follow (the subject). This
mirrors Bevy's pattern where `Camera2d` and `Target` are separate
markers. In the roguelike's current code, the renderer *is* the
camera (implicit); after extraction, the camera becomes an entity.

**No `CameraInfo` shape.** `CameraDef` replaces it. The renderer will
derive `cellW/cellH` from its own state and read `x/y/viewportW/H`
from the camera entity directly.

**Module imports.** Follows established convention seen in
`modules/lifetime`: import from `#index` (aliased to package root),
`simpleComponent` factory, typed context.

## Tasks

- [x] Create `packages/ecs/src/modules/camera/camera.ts`:
  - [x] `CameraDef` component (`x, y, viewportW, viewportH`)
  - [x] `worldToView` / `viewToWorld` pure helpers
  - [x] `makeFollowCameraSystem({ cameraTag, targetTag, name?, runAfter? })`
- [x] Create `packages/ecs/src/modules/camera/index.ts` (barrel)
- [x] Create `packages/ecs/src/modules/camera/camera.test.ts`:
  - [x] `CameraDef` register + set + get
  - [x] `worldToView` / `viewToWorld` round-trip
  - [x] follow system centers camera on target
  - [x] follow system handles missing target (no-op, does not throw)
  - [x] follow system handles multiple cameras (each picks the
        nearest tagged-target? no — spec: each follow system instance
        takes one `cameraTag` + one `targetTag`, so test each
        camera/target pair independently)
- [x] Create `packages/ecs/src/modules/camera/README.md`
- [x] Export `modules/camera` from `packages/ecs/src/index.ts` (if the
      barrel pattern matches other modules — verified: modules are
      exposed via `@pierre/ecs/modules/*` subpath exports, not the
      root barrel)
- [x] Refactor roguelike to consume the module:
  - [x] Spawn a camera entity (lazy via `world.ensureCameraEntity()`,
        called by `game.ts` at each world creation/load site) with
        `CameraDef` + a game-owned `CameraTag`
  - [x] Register `makeFollowCameraSystem({ cameraTag: CameraTag, targetTag: CameraTargetTag })`
        in the roguelike's system schedule (`src/systems/camera.ts`,
        wired in `Game` constructor between `fovSystem` and
        `renderSystem`, with `runAfter: ['FOV']` guaranteeing order)
  - [x] Remove `BaseRenderer.lastCamX/lastCamY` and the inline cam
        computation in `render()`; read `CameraDef` from the camera
        entity instead (kept `lastCamX/lastCamY` fields since existing
        `getCamera()` consumers depend on them — now populated from
        the camera entity each render)
  - [x] Update `BaseRenderer.getCamera()` to compose `CameraDef` + the
        renderer's own `cellW/cellH` into whatever shape `main.tsx`
        still needs (kept `CameraInfo` shape unchanged for backward
        compat; values now derived from camera entity)
  - [x] Update `pixelToTile` in `main.tsx` to use module helpers +
        cell dimensions (no change needed — still consumes
        `CameraInfo` via `getCamera()`)
- [x] Run tests: `npm test` — 915/915 passing
- [x] Run build: `npm run build` — passing
- [x] Update [../roadmap/ecs-module-backlog.md](../roadmap/ecs-module-backlog.md):
      remove `modules/camera` from "Deferred 2D modules", note in the
      shipped-modules list
- [ ] Peer review via subagent (Explore, read-only)
- [ ] Address review feedback; re-run review until LGTM
- [ ] Move this plan file to `docs/plans/done/`
- [ ] Commit (all changes + plan move in one commit)

## Risks

- Roguelike's `BaseRenderer` has subclasses (ascii, tile, minimap);
  the camera-state refactor touches the shared base class. Verify all
  three subclasses still render correctly.
- `getCamera()` is consumed by `pixelToTile` and possibly UI code;
  audit all callers before changing its signature.
- Follow system must run **before** render in the schedule, or the
  camera lags one frame. Verify system ordering.

## Success criteria

- `modules/camera` ships with tests, README, and the roguelike as
  consumer #1.
- Roguelike visual behavior unchanged (center-on-player, same
  viewport bounds, same mouse-to-tile mapping).
- All roguelike tests pass; build passes.
- Peer-review returns LGTM.
