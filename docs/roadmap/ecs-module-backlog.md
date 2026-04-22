# ECS Module Backlog

Companion to
[general-purpose-ecs-roadmap.md](general-purpose-ecs-roadmap.md) and
[prototype-games-roadmap.md](prototype-games-roadmap.md). Captures modules
surfaced by
[../plans/done/ecs-2d-engine-modules.md](../plans/done/ecs-2d-engine-modules.md)
that did not ship, plus the standard module set any mature engine
eventually grows. Nothing here is scheduled; each entry is either
explicitly deferred, explicitly speculative, or explicitly "we have
considered and rejected".

## Table of contents

- [ECS Module Backlog](#ecs-module-backlog)
  - [Table of contents](#table-of-contents)
  - [Conventions](#conventions)
    - [Status vocabulary](#status-vocabulary)
    - [Shape vs Scope](#shape-vs-scope)
    - [Version suffixes (V1 / V2 / …)](#version-suffixes-v1--v2--)
    - [Engine extension rule-book](#engine-extension-rule-book)
  - [Deferred 2D modules](#deferred-2d-modules)
    - [`modules/camera` V1 — ✅ shipped 2026-04-21](#modulescamera-v1---shipped-2026-04-21)
    - [`modules/camera` V2 — deferred](#modulescamera-v2--deferred)
    - [`RenderableDef` extensions — V2 shipped, V3 deferred](#renderabledef-extensions--v2-shipped-2026-04-22-v3-deferred)
    - [`ContinuousHashGrid2D(cellSize)` — deferred](#continuoushashgrid2dcellsize--deferred)
    - [`modules/input` event-mode variant — deferred](#modulesinput-event-mode-variant--deferred)
  - [3D siblings — speculative](#3d-siblings--speculative)
  - [Rigid-body physics — speculative](#rigid-body-physics--speculative)
  - [Standard engine modules](#standard-engine-modules)
    - [`modules/audio` — deferred](#modulesaudio--deferred)
    - [`modules/animation` — deferred](#modulesanimation--deferred)
    - [`modules/particles` — deferred](#modulesparticles--deferred)
    - [`modules/ui` — speculative](#modulesui--speculative)
    - [`modules/scene` — deferred](#modulesscene--deferred)
    - [`modules/save` — deferred](#modulessave--deferred)
    - [`modules/asset-loader` — deferred](#modulesasset-loader--deferred)
    - [`modules/tilemap` — deferred](#modulestilemap--deferred)
    - [`modules/pathfinding` V1 — ✅ shipped 2026-04-22](#modulespathfinding-v1---shipped-2026-04-22)
    - [`modules/pathfinding` V2 — deferred](#modulespathfinding-v2--deferred)
    - [`modules/visibility` — deferred](#modulesvisibility--deferred)
    - [`modules/debug` — deferred](#modulesdebug--deferred)
  - [Non-goals (declined)](#non-goals-declined)
  - [Promotion triggers — summary](#promotion-triggers--summary)

## Conventions

### Status vocabulary

- **✅ Shipped** — module is live in `@pierre/ecs` or an app, with at
  least one real consumer.
- **Deferred** — planned shape is clear; waiting on a concrete trigger
  (consumer, pain, or prototype).
- **Speculative** — shape is sketched but would only exist if a specific
  class of game is attempted.
- **Declined** — we have considered and rejected; rationale recorded to
  prevent re-litigating.

### Shape vs Scope

Each entry opens with a one-liner labelled either **Shape** or **Scope**:

- **Shape** — used only for ✅-shipped entries where the API is pinned.
  One line with concrete types / function signatures.
- **Scope** — used for everything else (deferred, speculative,
  declined). One or two lines describing what the module would cover.
  When a sketched API exists it shows up inside the details as
  "Probable shape".

### Version suffixes (V1 / V2 / …)

When a module ships but parts of its originally-imagined scope are
deliberately left out, the shipped slice becomes **V1** and a sibling
**V2** entry captures what was deferred. Each further round of deferral
increments: V3, V4, etc. Keeps the "this is done" and "there's more to
do" signals separate without rewriting history.

### Engine extension rule-book

Every entry follows the same rule: a module ships when **Path-A** (rule
of three — three internal consumers), **Path-B** (one internal
consumer + external canon), or **Path-C** (universal canon, zero
consumers required) is satisfied. Nothing ships speculatively. See
[../../packages/ecs/docs/extending-the-engine.md](../../packages/ecs/docs/extending-the-engine.md)
for the full rule-book including Path-C guardrails.

---

## Deferred 2D modules

### `modules/camera` V1 — ✅ shipped 2026-04-21

**Shape.** `CameraDef { x, y, viewportW, viewportH }` + pure
`worldToView` / `viewToWorld` helpers + `makeFollowCameraSystem` that
centers tagged cameras on a tagged target.

<details>
<summary>Details</summary>

X/y are the camera center (Bevy convention). The follow-camera system
iterates tagged targets and centers all tagged cameras on the first
target with a position. Consumed optionally by
`modules/render-canvas2d` — renderer uses identity transform without
it. Unit-agnostic (cell sizes stay in the app). See
[packages/ecs/src/modules/camera/README.md](../../packages/ecs/src/modules/camera/README.md).

**Consumers.**

- `@pierre/ecs` integration tests (in-package).
- Roguelike (`src/game/world.ts` registers `CameraDef` + `CameraTag`;
  `src/systems/camera.ts` wires `makeFollowCameraSystem` between FOV
  and Render; `src/rendering/base-renderer.ts` reads the camera entity
  via `world.cameraTag`).

**Promotion path taken.** Path-B (one internal consumer + external
canon: Bevy `Camera2dBundle`, Godot `Camera2D`, Phaser `Cameras`).

</details>

### `modules/camera` V2 — deferred

**Scope.** Features deliberately left out of V1: zoom, rotation,
deadzone, clamping, parallax, and pixel/tile helpers.

<details>
<summary>Details</summary>

**Trigger.** Second consumer that needs any of these. Today only the
roguelike uses the camera and it has none of these requirements. The
snake ↔ `modules/render-canvas2d` migration is also blocked on V2
(needs zoom to push the `cells → pixels` scale onto the camera
instead of baking it into every renderable).

**Rationale for deferral.** Each feature pays a real cost — zoom
invalidates viewport-space assumptions in the renderer, clamping
demands a world-bounds concept that doesn't exist in the core, parallax
adds a layer model, rotation adds a matrix-math hot path. Path-A /
Path-B promotion from a single consumer is how each lands.

</details>

### `RenderableDef` extensions — V2 shipped 2026-04-22, V3 deferred

**V2 shipped.** Promoted via Path-C (universal canon):

- `polygon` and `text` shape variants.
- Per-variant `anchor` (`top-left` | `center`) on `rect`/`circle`.
- Per-entity `blendMode: GlobalCompositeOperation`.
- Sibling components `RotationDef`, `ScaleDef`, `OpacityDef`,
  `RenderOrderDef` read opportunistically by `Canvas2DRenderer`. When
  none apply to an entity, output is byte-identical to V1 (no
  per-entity `save`/`restore`, no sort).

Canon basis: Pixi `Graphics` + `Sprite.anchor` + `DisplayObject.alpha`
/ `rotation` / `scale` / `zIndex` / `blendMode`; Phaser `GameObject`
origin + `rotation` / `scale` / `alpha` / `depth` / `blendMode`; LÖVE
`love.graphics.polygon` + `love.graphics.print` + `setBlendMode`.

Internal consumers: asteroids (polygon ship + thrust flame with
`RenderOrderDef`), platformer (coin circle with `anchor:'top-left'`
preserving AABB top-left physics semantics).

**V3 deferred** (still waiting on evidence / dependencies):

- **Sprite / texture variant.** Needs an asset-loader module first.
  Path-C on shape is clear; the blocker is the asset pipeline.
- **Tilemap variant.** Path-A (no internal consumer yet; snake's cell
  rendering currently goes through `rect`).
- **Canvas filters (`ctx.filter`).** Path-A (blur/drop-shadow/etc.
  are rarely used in practice; wait for a concrete ask).
- **Snake ↔ `modules/render-canvas2d` migration — deferred.** Snake
  stores `PositionDef` in cell coordinates and scales by `CELL` at
  draw time. A clean migration needs `modules/camera` V2 zoom so
  `Canvas2DRenderer` can apply the `cells → pixels` transform without
  snake reaching into every renderable to multiply. Tracked under
  `modules/camera` V2.

### `RenderableDef` extensions — archived trigger note

Pre-V2 audit (2026-04-22) found asteroids drawing its ship as a
rotated polyline and platformer drawing coins as circles via a bespoke
overlay pass. These were the Path-C-sufficient consumers that
unblocked V2 shipment. Archived for provenance.

### `ContinuousHashGrid2D(cellSize)` — deferred

**Scope.** Convenience wrapper around `HashGrid2D` + `cellOfPoint` /
`cellsForAabb` / `cellsForCircle` so callers don't project continuous
positions to cells by hand.

<details>
<summary>Details</summary>

**Trigger.** The manual projection pattern demonstrably hurts —
currently asteroids and platformer both find it ergonomic. Third
consumer or a reported pain point unblocks.

**Rationale.** Path-B deferral; the composition-in-app pattern is
explicit and debuggable, the wrapper would only hide one function call.

</details>

### `modules/input` event-mode variant — deferred

**Scope.** Event-driven action dispatch for turn-based games (single
keypress = single turn), complementary to the shipped poll-on-tick
`createInput`.

<details>
<summary>Details</summary>

**Probable shape.** An `EventInput<TAction>` that wraps
`InputProvider`, applies the same `InputMap`, and dispatches to a
subscriber callback on the keydown edge.

**Trigger.** A second turn-based consumer of `@pierre/ecs` appears,
OR a deliberate decision to design event-mode proactively to unblock
the roguelike migration.

**Rationale.** The shipped `createInput` (M5) is calibrated for
real-time games (snake / asteroids / platformer): poll-based,
flat-action enum, `KeyboardEvent.code` (layout-independent, no
modifier awareness). The roguelike's input is event-driven (keydown
emits the turn-action immediately), action-with-payload (move dx/dy),
and uses `KeyboardEvent.key` (so `>` for descend works as Shift+Period
on a US layout without explicit modifier tracking). Forcing the
roguelike onto the current `createInput` either produces glue code
that fights the engine model (split move into 4 directional actions,
manually combine `ShiftLeft`+`Period` for `>`, run a tick loop just
to poll), or settles for using `KeyboardProvider` only and bringing
the entire mapping layer back in-app — which saves ~5 lines and is
not a real win.

The honest split is: `createInput` for real-time, `EventInput` for
turn-based. Promote per the engine's ≥2-real-consumer rule. Until
then, the roguelike keeps its existing `src/ui/input.ts` mapping
layer and DOM listeners — those are the right shape for that game.

</details>

---

## 3D siblings — speculative

**Scope.** Parallel 3D-dimension modules (transform, motion, collision,
kinematics, render-webgl/webgpu, camera-3d) that ship alongside the 2D
stack rather than replacing it.

<details>
<summary>Details</summary>

Forward-looking per the 2D-vs-3D strategy in the shipped plan: when 3D
lands, dimension-sensitive modules ship as **parallel siblings**, not
extensions or renames (Godot / flecs model). All entries below exist
only if a 3D prototype is attempted, and none is scheduled.

| Module | Shape | Canon |
|---|---|---|
| `modules/transform-3d` | `Position3DDef {x,y,z}`, quaternion `Rotation3DDef`, `ScaleDef` | Bevy `Transform`, Unity, Godot `Node3D` |
| `modules/motion-3d` | 3-vector velocity integrator + optional 3D bounds | Bevy integrators |
| `modules/collision-3d` | `ShapeAabb3Def`, `ShapeSphereDef`, optional `ShapeObbDef`; AABB3 / sphere / OBB narrowphase | Bevy `bevy_rapier3d`, PhysX primitives |
| `modules/kinematics-3d` | Arcade 3D character controller — gravity + axis-separated resolution against statics | Unity `CharacterController`, Godot `CharacterBody3D` |
| `modules/render-webgl` | `Renderer<TCtx>` implementation backed by WebGL | three.js, Babylon |
| `modules/render-webgpu` | Same interface, WebGPU backend | Bevy WGPU, three.js WebGPU renderer |
| `modules/camera-3d` | Perspective + orthographic projection, frustum, view matrix | Bevy `Camera3dBundle`, Unity `Camera` |

**Trigger for the whole group.** A scoped 3D prototype (matches
[prototype-games-roadmap.md](prototype-games-roadmap.md)'s ladder — 3D
platformer or similar). Until then, the 2D stack is the only stack.

**Rules (re-affirmed from the shipped plan).**

- Do not add `z` to `PositionDef`. Breaks `HashGrid2D`, every query, and
  the 2D contract.
- Do not preemptively rename `PositionDef` → `Position2DDef`. Retroactive
  rename only if mixed 2D/3D games prove it ambiguous.
- `SpatialStructure<TPos>` already generic in core — a future
  `HashGrid3D` ships as another backend with zero core change. That's
  why spatial is dimension-agnostic and isn't duplicated above.

</details>

---

## Rigid-body physics — speculative

**Scope.** Full rigid-body simulation (mass, restitution, constraints,
continuous collision across many dynamic bodies) distinct from the
shipped arcade `modules/kinematics`.

<details>
<summary>Details</summary>

**Probable shape.** Either roll our own (AABB-only, minimal) or adapt
`planck.js` / `rapier-js`. Integrates with `SpatialStructure` via a
physics-appropriate backend (BVH / SweepAndPrune). See the M8 entry
in
[general-purpose-ecs-roadmap.md](general-purpose-ecs-roadmap.md) for
the split between arcade (shipped) and rigid-body (this backlog item).

**Trigger.** A prototype that arcade physics genuinely cannot handle —
typical examples: stacking crates with realistic settle, rope / chain,
jointed ragdoll, soft-body, vehicles with suspension.

**Rationale for deferral.** Arcade covers platformers, top-down action,
twin-stick shooters, and puzzle-physics-lite. Full physics is a large
ongoing commitment (authoring tools, debug viz, determinism tuning) and
should not be spent without a game design that demands it.

</details>

---

## Standard engine modules

Every mature engine eventually ships these. Listed with scope sketches
so "what would this even look like" is not a greenfield question when
the time comes.

### `modules/audio` — deferred

**Scope.** `AudioProvider` interface with `WebAudioProvider` default,
`AudioSourceDef` / `AudioListenerDef` components, and a one-shot
playback system tied to events.

<details>
<summary>Details</summary>

**Probable shape.** Interface `AudioProvider` with `play(id, opts?)`,
`stop(handle)`, `setVolume(channel, v)`. Components:
`AudioSourceDef { clipId, volume?, loop? }`, `AudioListenerDef { }`
(for spatial audio — optional). Systems: `makeAudioSystem` fires
one-shots in response to events, ties `AudioSourceDef` entities to
handles. Tick-agnostic — uses raw timestamps, not logic ticks.

**Trigger.** First prototype or roguelike feature that ships with sound.
All three current prototypes are silent; the roguelike has no audio
pipeline.

**Canon.** Unity `AudioSource` / `AudioListener`, Godot `AudioStream*`,
Phaser `SoundManager`, Bevy `bevy_audio`.

</details>

### `modules/animation` — deferred

**Scope.** Sprite-frame animation, tweens, and (much later) skeletal /
2D rig animation — probably as three separate sub-modules.

<details>
<summary>Details</summary>

**Probable shape.**

- **Sprite animation** — `SpriteAnimationDef { frames, fps, loop }`
  - frame-advance system tied to an `AnimationFrameTickSource`.
- **Tweens** — `TweenDef { target, from, to, durationMs, easing }` +
  system that interpolates and fires `onComplete` events.
- **Skeletal / 2D rigs** — much later; a second consumer must request
  it (likely with a 3D prototype).

**Trigger.** Any prototype with non-static sprites, or any roguelike
feature that wants tweened UI (e.g. damage numbers floating up).

**Canon.** Unity `Animator`, Godot `AnimationPlayer` / `Tween`, Bevy
`bevy_animation`, GSAP (tweens).

</details>

### `modules/particles` — deferred

**Scope.** `ParticleEmitterDef` + emitter system that spawns
short-lived entities rendered via the existing `RenderableDef`
variants.

<details>
<summary>Details</summary>

**Probable shape.** `ParticleEmitterDef { rate, lifetimeMs, velocity, … }`

- emitter system that spawns short-lived entities (likely consumes
`modules/lifetime`). Rendered via `modules/render-canvas2d` using
existing `RenderableDef` variants — no special particle renderer in v1.

**Trigger.** Second prototype that wants visual juice (explosions, dust,
impact sparks). Asteroids currently uses ad-hoc spawned entities for the
death burst — if a second consumer does the same, Path-A promotes.

**Canon.** Unity `ParticleSystem`, Godot `GPUParticles2D`, Phaser
`ParticleEmitter`.

</details>

### `modules/ui` — speculative

**Scope.** Game-facing UI as ECS — in-world HUDs, damage numbers,
inventory widgets — distinct from `modules/render-canvas2d` and from
app-layer DOM UI.

<details>
<summary>Details</summary>

**Trigger.** A second prototype that needs in-game UI widgets. Today the
roguelike's UI is DOM + app code; snake/asteroids/platformer use the
canvas directly. If a prototype ships world-space HUDs, start planning.

**Rationale for speculative.** ECS-UI is controversial; some engines
(Bevy) do it, others (Unity UGUI, Godot `Control`) keep UI on a
dedicated scene graph. Picking a side speculatively is waste.

**Canon.** Bevy `bevy_ui`, flecs UI addons.

</details>

### `modules/scene` — deferred

**Scope.** Bundle-a-world-with-its-content type, optional scene stack
(push/pop), and scene transitions; splits into a minimal
`scene-transition` slice and a full scene-stack variant.

<details>
<summary>Details</summary>

**Probable shape.** `Scene` type bundling "a world + its content
registration + its systems". Scene stack (push/pop for pause menus,
modal states), scene transitions with fade helpers, scene
serialization (overlaps with `modules/save`).

**Status.** Audit on 2026-04-21 noted that the roguelike already
implements a *partial* version of this — `Game.pendingTransition`
(deferred apply on tick boundary), `Game.applyDescend` (level swap +
map regeneration), and `World.transferPlayer` (cross-world entity
migration). That subset — queue-and-apply level transitions with
entity transfer — is engine-worthy and standalone. The full scene
system (stack / push / pop / pause modals) is not in the roguelike
and has no consumer.

**Trigger.** Two distinct triggers, mapped to two distinct shippable
slices:

- `modules/scene-transition` (minimal) — promote when a second
  multi-level game appears, or as a Path-B precursor based on the
  roguelike alone. Shape: `pendingTransition` queue + tick-boundary
  apply hook + `transferEntities(ids, fromWorld, toWorld)` helper.
- `modules/scene` (full stack) — defer until a game actually needs
  modal scenes (pause menu rendered as a separate scene, options
  overlay, etc.). The roguelike's React-based DOM panels cover this
  today.

**Canon.** Unity `SceneManager`, Godot scenes, Bevy `States`.

</details>

### `modules/save` — deferred

**Scope.** ECS-level world serialization (`toJSON` / `fromJSON`)
traversing every registered component store, plus a versioned
migration registry.

<details>
<summary>Details (one consumer present)</summary>

**Probable shape.** `EcsWorld.toJSON()` / `EcsWorld.fromJSON(blob)`
traversing every registered component store, plus a versioned
migration registry that chains `migrate(from, to)` transforms across
save format revisions. App-layer game state (world-specific blobs,
settings, save slots) composes on top.

**Status.** Audit on 2026-04-21 found a full implementation already in
the roguelike: `World.fromJSON` in `src/game/world.ts`, `SaveBlob` /
`SavedWorldData` / `parseSaveBlob` in `src/persistence/save-load.ts`,
and a chain-building `MigrationRegistry` in
`src/persistence/migrations.ts`. Component stores serialize as
`Array<[EntityId, ComponentValue]>` — generic shape, no game-specific
coupling in the serialization layer itself. Roguelike is consumer #1.

**Trigger.** Either Path-A (any second consumer that needs save/load —
most prototypes will eventually) or Path-B (extract on the roguelike
alone, since persistence is canon table-stakes for any non-arcade
engine). The migration registry is the most interesting piece — every
shipped game eventually needs save-format evolution, and there is no
idiomatic in-engine answer today.

**Canon.** Unity `JsonUtility` + custom save systems, Godot
`ResourceSaver`, Bevy `bevy_save` (community), Phaser scene-data
serialization.

</details>

### `modules/asset-loader` — deferred

**Scope.** Async loader for textures / audio / JSON / fonts with
progress tracking, typed handles, and a URL-keyed cache.

<details>
<summary>Details</summary>

**Probable shape.** Async loader with progress tracking
(`onProgress(loaded, total)`), handles (`AssetHandle<T>`), a cache
keyed by URL. Optional: hot reload in dev.

**Trigger.** A game that ships more than a handful of assets — today
everything is bundled via Vite imports which is fine for small
prototypes. A game with variable-content levels (downloadable packs,
mod support) flips this urgent.

**Canon.** Unity `AddressableAssets`, Godot `ResourceLoader`, Phaser
`LoaderPlugin`, Bevy `AssetServer`.

</details>

### `modules/tilemap` — deferred

**Scope.** `TilemapDef` + matching renderer pass for explicit authored
tile grids (Zelda-likes, Tiled-imported levels).

<details>
<summary>Details</summary>

**Probable shape.** `TilemapDef { widthTiles, heightTiles, tileW, tileH, data }`
with a matching renderer pass. Distinct from the roguelike's `GameMap`
(app-layer, narrative-tile) and distinct from `modules/spatial` (which
indexes entities, not tiles).

**Trigger.** A prototype that has explicit authored levels rendered as
a grid of tiles (e.g. a Zelda-like, a roguelite with handcrafted rooms,
a platformer with Tiled-authored levels). Current platformer uses
procedurally-placed AABB platforms, so it doesn't qualify yet.

**Canon.** Unity `Tilemap`, Godot `TileMap`, Phaser `Tilemap`, Tiled
editor as the external authoring tool.

</details>

### `modules/pathfinding` V1 — ✅ shipped 2026-04-22

**Shape.** `findPath({ from, to, traversable, neighbors?, cost?,
heuristic?, maxCost? })` — pure A\* function, grid-agnostic.
Engine-agnostic defaults: 8-directional neighbors, `2` cardinal /
`3` diagonal cost, weighted-Chebyshev heuristic.

<details>
<summary>Details</summary>

**What's pluggable and what isn't.** V1 ships **one** algorithm (A\*)
with pluggable *parameters*: neighbor generation, edge cost,
heuristic, and traversability are all caller-supplied (with sensible
defaults for 8-dir uniform grids). That covers 4-dir Manhattan,
8-dir Chebyshev, weighted terrain, custom blockers, and bounded
search via `maxCost`. It does **not** let you swap in a different
algorithm — JPS, flow fields, bidirectional search, and D\* Lite all
require their own functions and are deferred to V2. The original
scope used "pluggable algorithms" loosely; V1's reading is
"parameter-pluggable A\*".

No ECS touch points — the module is a pure function living at
`@pierre/ecs/modules/pathfinding`. String keys (`"x,y"`) for the
internal open-set — unbounded coordinates, no grid-size
assumptions. See
[packages/ecs/src/modules/pathfinding/README.md](../../packages/ecs/src/modules/pathfinding/README.md).

**Consumers.**

- Roguelike auto-path (`Game.requestAutoPath` in `src/game/game.ts`)
  via adapter `findMapPath(..., { requireExplored: true })` in
  [src/mechanics/map-pathfinding.ts](../../src/mechanics/map-pathfinding.ts).
- Roguelike `basicAI` chase (`src/systems/ai.ts`) via the same
  adapter with `requireExplored: false` (monsters are not
  fog-limited) — replaced the greedy-step corner-stuck chase logic.

**Promotion path taken.** Path-B (two internal consumers + external
canon: rot.js `Path.AStar`, libtcod `TCODPath`, Godot `AStar2D`).

</details>

### `modules/pathfinding` V2 — deferred

**Scope.** Additional algorithms (JPS, flow fields, bidirectional,
D\* Lite) and A\* optimizations (path smoothing, binary-heap
open-set) that V1 intentionally omits.

<details>
<summary>Details</summary>

**Trigger.** Each sub-feature promotes on its own ≥2-consumer rule.
Likely first movers: a strategy prototype with many simultaneous
pathers (flow fields), or profile evidence that the linear-scan
open-set is the bottleneck on a real-world map (binary heap).

**Rationale for deferral.** None of the deferred features pay for
themselves at rogue-scale (80×60 grids, single-pather-per-turn
workloads). A\* with linear open-set returns in well under a
millisecond on these maps.

</details>

### `modules/visibility` — deferred

**Scope.** Spatial visibility primitives (line-of-sight, field-of-view)
layered on `SpatialStructure`, predicate-driven, sibling to
`modules/pathfinding`.

<details>
<summary>Details (one consumer present)</summary>

**Probable shape.** Algorithm-pluggable (Bresenham, recursive
shadowcasting, permissive FOV, …) + `blocksSight(x,y)` predicate;
emits a per-tile / per-cell visibility mask. Same shape as
`modules/pathfinding` (algorithm + predicate), different concern.

**Status.** Audit on 2026-04-21 found a recursive-shadowcasting FOV in
`src/systems/fov.ts` (8-octant, RogueBasin algorithm) and a Bresenham
line + `hasLineOfSight` in `src/mechanics/line.ts`. Both are pure
algorithms with portable shape — the only coupling is to
`map.blocksSight`. Roguelike is consumer #1; promotion blocked on
lack of a second consumer (any game with sight cones / line-of-fire /
stealth mechanics would qualify).

**Trigger.** Second consumer needing FOV or LOS — a stealth prototype,
a top-down shooter with cover, a tactics game with sight lines.

**Canon.** Unity NavMesh `Raycast`, Godot `RayCast2D` + `VisibleOnScreen`,
broadly: every roguelike framework (libtcod, rot.js) ships FOV as a
first-class primitive separate from pathing.

</details>

### `modules/debug` — deferred

**Scope.** In-game debug overlays — gizmos, entity inspector,
frame-time graphs, system-timing breakdown — dev-build only.

<details>
<summary>Details</summary>

**Probable shape.** Gizmo rendering (show AABBs, show spatial grid,
show FOV cones), a live entity inspector, frame-time / tick-time
graphs, system-timing breakdown. Tree-shaken out of production
builds.

**Trigger.** Enough friction debugging existing prototypes that a
one-off `drawDebug` call inside `Canvas2DRenderer` is no longer enough.
Platformer's static-collision overlay already lives in the example —
when a second consumer wants a similar toggle, Path-A promotes.

**Canon.** Unity `Gizmos` / `Debug.DrawRay`, Godot `Debug` tab,
`dat.gui` / `lil-gui` (DOM-based), Tracy / Optick for native engines.

</details>

---

## Non-goals (declined)

Items deliberately rejected, not just deferred — recorded so future
"should we build X?" questions have an answer.

<details>
<summary>Entity hierarchy / parenting</summary>

Bevy-style `Parent(Entity)` / `Children` with transform propagation.

**Declined.** The roguelike and all three prototypes are flat. Parenting
bakes a cost (transform-propagation dirty tracking, cyclic-reference
guards, lifetime rules) into every game whether or not it uses the
feature. Ship only if a prototype genuinely needs it — and then
carefully.

</details>

<details>
<summary>Visual editor / inspector as part of the engine</summary>

Unity / Unreal / Godot editor as core engine feature.

**Declined.** This is a code-first engine. A dev-mode inspector panel
belongs in `modules/debug` (scope: diagnose, not author). Persistent
authoring lives in content files + code, per the established
content-registration pattern.

</details>

<details>
<summary>Generic asset pipeline / build plugin</summary>

Texture packer, audio compressor, atlas builder integrated with the
build system.

**Declined.** Vite covers the current scale. If a game ships large
asset volumes, point it at an external tool (TexturePacker, ffmpeg)
invoked by a `package.json` script — no engine involvement needed.

</details>

<details>
<summary>Multi-threading / worker-based parallelism</summary>

Rayon-style parallel system execution.

**Declined for now.** JavaScript's cooperative concurrency model and
the single-threaded-per-context reality mean workers require
explicit `structuredClone` across boundaries. For the games this
engine targets (roguelike + 2D prototypes), single-threaded is plenty.
Revisit if a prototype ships that's genuinely CPU-bound on the main
thread.

</details>

---

## Promotion triggers — summary

When any of the below becomes true, open a plan for the matching module.

| Signal | Unblocks |
|---|---|
| Scrolling prototype with zoom / clamping / parallax, or snake migration | `modules/camera` V2 (also unblocks snake ↔ render-canvas2d) |
| Asset-loader lands + sprite-rendering prototype | `RenderableDef` sprite/texture variant (V3) |
| 3D prototype scoped | All 3D sibling modules |
| Stacking / ragdoll / vehicle prototype | Rigid-body physics |
| First prototype with sound | `modules/audio` |
| Sprite animation or tween in any prototype | `modules/animation` |
| Second prototype with FX bursts | `modules/particles` |
| Second app with multiple runtime worlds | `modules/scene` |
| Asset volume exceeds Vite import comfort | `modules/asset-loader` |
| Authored tile-grid level in any prototype | `modules/tilemap` |
| Flow-field / many-pather prototype | `modules/pathfinding` V2 |
| Stealth / line-of-sight prototype | `modules/visibility` |
| Second debug-overlay consumer | `modules/debug` |

Every promotion still runs through the engine extension rule-book
(Path-A, Path-B canon, or Path-C universal canon) — this table just
catalogs the
likely first signals.
