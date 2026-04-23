# 3D Platformer Prototype — Rung 7

Rung 7 in [prototype-games-roadmap.md](../roadmap/prototype-games-roadmap.md):
a tiny 3D platformer built on three.js that proves `@pierre/ecs`'s
abstractions survive a jump from 2D to 3D without edits to the engine.

## Assumption under test

Every previous rung has kept positions 2D (`{x, y}`), rendered through
canvas2d or DOM, and used `HashGrid2D` (or brute force) for broadphase.
Rung 7 breaks all three at once:

- Positions become 3D (`{x, y, z}`).
- Rendering moves to GPU via three.js with its own scene-graph.
- Physics becomes 3D AABB sweep resolution.

If `@pierre/ecs` is genuinely domain-neutral, no engine file needs
editing. That is the single thing this prototype proves.

## Non-goals

- A game. No menus, no score UI beyond a DOM counter, no audio, no
  enemies, no level editor, no serialization.
- Art. MeshBasicMaterial / MeshStandardMaterial with flat colors, no
  textures, no models.
- Pointer-lock FPS controls. Camera yaw is driven by Q/E keys so we
  don't eat a day on pointer-lock UX. The chase-cam auto-follows the
  cube.
- Engine physics. The kinematics module is 2D-only; we write a tiny
  3D swept-AABB resolver inline in the example. No `@pierre/ecs/modules/kinematics3d`
  is introduced — that would be a module decision for the roadmap, not
  a prototype's call.
- Using `simpleComponent` for Position3D. `simpleComponent` takes flat
  `{ [K]: 'number' | 'boolean' | 'string' }` schemas, which is fine
  for `{x, y, z}` — we use it as-is.

## Plan

- [x] Create plan doc (this file).
- [x] Scaffold `packages/ecs/examples/platformer-3d/` (package.json,
      tsconfig, vite.config on port 5180, index.html).
- [x] Add `three` + `@types/three` as example-local devDependencies.
- [x] `src/components/` — `Position3DDef`, `Velocity3DDef`,
      `ShapeAabb3DDef`, `GroundedDef`, `CoinValueDef`, tags
      (`PlayerTag`, `StaticBodyTag`, `CoinTag`).
- [x] `src/game.ts` — `GameState`, `makeWorld`, `spawnPlayer`,
      `spawnPlatform` (box-static), `spawnCoin`, hardcoded level
      (ground + 4 floating platforms + 5 coins), constants.
- [x] `src/systems/input.ts` — WASD moves in the camera-relative XZ
      plane, Space jumps (edge-triggered, only when grounded), Q/E
      rotate the camera yaw. No air-control subtlety.
- [x] `src/systems/kinematics3d.ts` — gravity + 3-axis penetration
      resolution (X, then Z, then Y); set `Grounded.onGround` on
      successful downward contact. Brute-force iterate `StaticBodyTag`
      — level has ~6 statics so a broadphase is overkill.
- [x] `src/systems/pickup.ts` — AABB vs AABB player↔coin trigger;
      reuse `makeTriggerSystem` if it tolerates 3D AABBs, else roll a
      local 3-axis overlap check.
- [x] `src/render.ts` — three.js scene: `WebGLRenderer`,
      `PerspectiveCamera`, a `Scene`, `AmbientLight` +
      `DirectionalLight`, and an `EntityId → Object3D` sync registry.
      Chase camera lerps toward player every render frame.
- [x] `src/main.ts` — wire world + scheduler + `TickRunner`
      (`FixedIntervalTickSource` at 60 Hz) + render on
      `AnimationFrameTickSource`; keyboard-only input via
      `KeyboardProvider`; respawn when `y < RESPAWN_Y`; teardown
      disposes the renderer, the scene, and the input.
- [x] Register the example in `packages/ecs/examples/hub/`
      (package.json dep + `main.ts` card).
- [x] Update `packages/ecs/examples/README.md` status and
      `docs/roadmap/prototype-games-roadmap.md` status (Rung 7 landed).
- [x] `npm run build -w @pierre/ecs-example-platformer-3d` passes.
- [x] Hub builds with the new card.
- [x] Write `POSTMORTEM.md` — focus on: (1) what 2D-ness, if any,
      leaked through `@pierre/ecs` APIs; (2) three.js scene-graph vs
      ECS authority split; (3) what a future `modules/spatial3d` would
      need.
- [x] Peer-review loop via `runSubagent` until LGTM.

## Engine gaps to watch for (predictions)

1. **`PositionDef` is 2D.** Not really a gap — the engine ships with a
   2D `Position` for convenience, and any 3D app defines its own. The
   postmortem should confirm that every engine API that touches
   position (`render-canvas2d`, `HashGrid2D`, `kinematics`) stayed out
   of our way rather than insisting on 2D types.
2. **`HashGrid2D`** will not be used here. A future `HashGrid3D` or a
   generic `SpatialStructure<TPos>` is implied by the roadmap's M1 work,
   but Rung 7 doesn't force the issue — brute force is fine at this
   scale.
3. **`render-canvas2d` module** obviously can't render 3D. The
   prototype must not import from it at all. If the `RenderableDef`
   component sneaks in anywhere (e.g. a shared component file) the
   postmortem flags it.
4. **`makeTriggerSystem`** accepts arbitrary `overlaps`/`broadphase`
   callbacks and should be 3D-safe, but we validate that.
5. **`AnimationFrameTickSource`** ignores `document.visibilitychange`
   by browser default — three.js renderers should pause when the tab
   is hidden. Watch for a ghost render on tab-switch.

## Success criteria

- A cube jumps on platforms and collects coins in a 3D scene rendered
  via three.js.
- Falling below the ground respawns the player at the start with
  score reset.
- Q/E rotate the camera smoothly; chase-cam follows the cube.
- Zero edits to `packages/ecs/src/**`.
- Engine package still passes `npm run build -w @pierre/ecs`.
- Hub builds and the new example launches from the landing page.
- Example code stays ~1200 LOC (roadmap budget).
