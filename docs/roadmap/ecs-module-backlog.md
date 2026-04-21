# ECS Module Backlog

Companion to
[general-purpose-ecs-roadmap.md](general-purpose-ecs-roadmap.md) and
[prototype-games-roadmap.md](prototype-games-roadmap.md). Captures modules
surfaced by
[../plans/done/ecs-2d-engine-modules.md](../plans/done/ecs-2d-engine-modules.md)
that did not ship, plus the standard module set any mature engine
eventually grows. Nothing here is scheduled; each entry is either
explicitly deferred or explicitly "we may never build this, and here's
why".

### Status vocabulary

- **Deferred** — planned shape is clear; waiting on a concrete trigger
  (consumer, pain, or prototype).
- **Speculative** — shape is sketched but would only exist if a specific
  class of game is attempted.
- **Declined** — we have considered and rejected; rationale recorded to
  prevent re-litigating.

Every entry follows the engine extension rule-book: a module ships when
Path-A (rule of three — three internal consumers) or Path-B (two internal
consumers + external canon) is satisfied. Nothing ships speculatively.

---

## Deferred 2D modules

### `modules/camera` — deferred

**Scope.** `CameraDef { x, y, zoom, rotation, viewportW, viewportH }`,
pure `worldToScreen` / `screenToWorld` helpers, optional
`makeFollowCameraSystem({ targetTag, deadzone? })`. Consumed optionally by
`modules/render-canvas2d` — renderer uses identity transform without it.

**Trigger.** First prototype or feature that needs to scroll beyond the
viewport. Platformer currently fits on one screen; asteroids wraps; snake
is grid-bound. Once a scrolling prototype is scoped, planning resumes.

**Rationale for deferral.** Path-B explicit: no real consumer today, and
the external canon (Bevy `Camera2dBundle`, Godot `Camera2D`, Phaser
`Cameras`) is well-understood enough that deferring costs nothing.

### `RenderableDef` extensions — deferred

**Scope.** `rotation`, `scale`, and `opacity` fields on the
`RenderableDef` discriminated union used by `modules/render-canvas2d`.

**Trigger.** Second consumer that needs any of them. Asteroids draws
rotated triangles today via a custom overlay pass around
`Canvas2DRenderer`; that pattern holds until a second consumer wants the
same capability, at which point Path-A promotes the field into the
component.

**Rationale.** Path-A (rule of three) on component shape — adding fields
speculatively bloats the hot path of every render query.

### `ContinuousHashGrid2D(cellSize)` — deferred

**Scope.** Convenience wrapper around the existing `HashGrid2D` +
`cellOfPoint` / `cellsForAabb` / `cellsForCircle` helpers. Would remove
the boilerplate of "project a continuous position to a cell before
calling `add` / `queryAt`".

**Trigger.** The manual projection pattern demonstrably hurts —
currently asteroids and platformer both find it ergonomic. Third
consumer or a reported pain point unblocks.

**Rationale.** Path-B deferral; the composition-in-app pattern is
explicit and debuggable, the wrapper would only hide one function call.

### `modules/input` event-mode variant — deferred

**Scope.** A complementary input layer that emits actions
synchronously on key event, rather than the current poll-on-tick
`InputState`. Designed for turn-based games where a single keypress
*is* the turn — no tick loop runs just to sample input. Probable
shape: an `EventInput<TAction>` that wraps `InputProvider`,
applies the same `InputMap`, and dispatches to a subscriber callback
on the keydown edge.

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

---

## 3D siblings

Forward-looking per the 2D-vs-3D strategy in the shipped plan: when 3D
lands, dimension-sensitive modules ship as **parallel siblings**, not
extensions or renames (Godot / flecs model). All entries below are
**speculative** — they exist only if a 3D prototype is attempted, and
none is scheduled.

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

---

## Rigid-body physics — speculative

Distinct from the shipped `modules/kinematics` (arcade physics). Would
add rigid bodies, colliders, constraints, mass, restitution, continuous
collision across many dynamic bodies, and broadphase that is physics-body
aware (BVH / SweepAndPrune).

**Shape.** Either roll our own (AABB-only, minimal) or adapt
`planck.js` / `rapier-js`. Integrates with `SpatialStructure` via a
physics-appropriate backend (BVH). See the M8 entry in
[general-purpose-ecs-roadmap.md](general-purpose-ecs-roadmap.md) for
the split between arcade (shipped) and rigid-body (this backlog item).

**Trigger.** A prototype that arcade physics genuinely cannot handle —
typical examples: stacking crates with realistic settle, rope / chain,
jointed ragdoll, soft-body, vehicles with suspension.

**Rationale for deferral.** Arcade covers platformers, top-down action,
twin-stick shooters, and puzzle-physics-lite. Full physics is a large
ongoing commitment (authoring tools, debug viz, determinism tuning) and
should not be spent without a game design that demands it.

---

## Standard engine modules (backlog)

Every mature engine eventually ships these. Listed with scope sketches
so "what would this even look like" is not a greenfield question when
the time comes.

### `modules/audio` — deferred

**Scope.** Interface `AudioProvider` with `play(id, opts?)`,
`stop(handle)`, `setVolume(channel, v)`. Default `WebAudioProvider`.
Components: `AudioSourceDef { clipId, volume?, loop? }`,
`AudioListenerDef { }` (for spatial audio — optional).
Systems: `makeAudioSystem` fires one-shots in response to events, ties
`AudioSourceDef` entities to handles. Tick-agnostic — uses raw
timestamps, not logic ticks.

**Trigger.** First prototype or roguelike feature that ships with sound.
All three current prototypes are silent; the roguelike has no audio
pipeline.

**Canon.** Unity `AudioSource` / `AudioListener`, Godot `AudioStream*`,
Phaser `SoundManager`, Bevy `bevy_audio`.

### `modules/animation` — deferred

**Scope.** Three flavors, likely three sub-modules:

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

### `modules/particles` — deferred

**Scope.** `ParticleEmitterDef { rate, lifetimeMs, velocity, … }` +
emitter system that spawns short-lived entities (likely consumes
`modules/lifetime`). Rendered via `modules/render-canvas2d` using
existing `RenderableDef` variants — no special particle renderer in v1.

**Trigger.** Second prototype that wants visual juice (explosions, dust,
impact sparks). Asteroids currently uses ad-hoc spawned entities for the
death burst — if a second consumer does the same, Path-A promotes.

**Canon.** Unity `ParticleSystem`, Godot `GPUParticles2D`, Phaser
`ParticleEmitter`.

### `modules/ui` — speculative

**Scope.** Game-facing UI as ECS — health bars, floating damage numbers,
inventory panels rendered in world-space or screen-space. Distinct from
`modules/render-canvas2d` (world entities) and distinct from the
roguelike's DOM-based UI panels (app-layer, not engine).

**Trigger.** A second prototype that needs in-game UI widgets. Today the
roguelike's UI is DOM + app code; snake/asteroids/platformer use the
canvas directly. If a prototype ships world-space HUDs, start planning.

**Rationale for speculative.** ECS-UI is controversial; some engines
(Bevy) do it, others (Unity UGUI, Godot `Control`) keep UI on a
dedicated scene graph. Picking a side speculatively is waste.

**Canon.** Bevy `bevy_ui`, flecs UI addons.

### `modules/scene` — deferred

**Scope.** `Scene` type bundling "a world + its content registration +
its systems". Scene stack (push/pop for pause menus, modal states),
scene transitions with fade helpers, scene serialization (overlaps with
M5 Save).

**Trigger.** Second app-layer consumer that juggles multiple runtime
worlds. Roguelike has one world; each prototype has one world; no need
yet.

**Canon.** Unity `SceneManager`, Godot scenes, Bevy `States`.

### `modules/asset-loader` — deferred

**Scope.** Async loader for textures, audio, JSON data, fonts. Progress
tracking (`onProgress(loaded, total)`), handles (`AssetHandle<T>`), a
cache keyed by URL. Optional: hot reload in dev.

**Trigger.** A game that ships more than a handful of assets — today
everything is bundled via Vite imports which is fine for small
prototypes. A game with variable-content levels (downloadable packs,
mod support) flips this urgent.

**Canon.** Unity `AddressableAssets`, Godot `ResourceLoader`, Phaser
`LoaderPlugin`, Bevy `AssetServer`.

### `modules/tilemap` — deferred

**Scope.** `TilemapDef { widthTiles, heightTiles, tileW, tileH, data }`
with a matching renderer pass. Distinct from the roguelike's `GameMap`
(app-layer, narrative-tile) and distinct from `modules/spatial` (which
indexes entities, not tiles).

**Trigger.** A prototype that has explicit authored levels rendered as
a grid of tiles (e.g. a Zelda-like, a roguelite with handcrafted rooms,
a platformer with Tiled-authored levels). Current platformer uses
procedurally-placed AABB platforms, so it doesn't qualify yet.

**Canon.** Unity `Tilemap`, Godot `TileMap`, Phaser `Tilemap`, Tiled
editor as the external authoring tool.

### `modules/pathfinding` — deferred

**Scope.** Pluggable algorithm (A*, JPS, flow fields) layered on
`SpatialStructure`. Accepts a cost function + a traversability predicate
so the same module serves grid games and continuous games.

**Trigger.** Roguelike AI upgrade beyond "line-of-sight + greedy chase"
is the most likely trigger — currently monsters in the roguelike use
simple heuristics. A strategy prototype or large-map roguelike forces
proper pathfinding.

**Canon.** Unity `NavMesh`, Godot `Navigation2D`, Bevy `bevy_pathfinding`
(community).

### `modules/debug` — deferred

**Scope.** In-game debug overlays — gizmo rendering (show AABBs, show
spatial grid, show FOV cones), a live entity inspector, frame-time /
tick-time graphs, system-timing breakdown. Debug-only; trees-haken out
of production builds.

**Trigger.** Enough friction debugging existing prototypes that a
one-off `drawDebug` call inside `Canvas2DRenderer` is no longer enough.
Platformer's static-collision overlay already lives in the example —
when a second consumer wants a similar toggle, Path-A promotes.

**Canon.** Unity `Gizmos` / `Debug.DrawRay`, Godot `Debug` tab,
`dat.gui` / `lil-gui` (DOM-based), Tracy / Optick for native engines.

---

## Non-goals (declined)

Items deliberately rejected, not just deferred — recorded so future
"should we build X?" questions have an answer.

### Entity hierarchy / parenting

Bevy-style `Parent(Entity)` / `Children` with transform propagation.

**Declined.** The roguelike and all three prototypes are flat. Parenting
bakes a cost (transform-propagation dirty tracking, cyclic-reference
guards, lifetime rules) into every game whether or not it uses the
feature. Ship only if a prototype genuinely needs it — and then
carefully.

### Visual editor / inspector as part of the engine

Unity / Unreal / Godot editor as core engine feature.

**Declined.** This is a code-first engine. A dev-mode inspector panel
belongs in `modules/debug` (scope: diagnose, not author). Persistent
authoring lives in content files + code, per the established
content-registration pattern.

### Generic asset pipeline / build plugin

Texture packer, audio compressor, atlas builder integrated with the
build system.

**Declined.** Vite covers the current scale. If a game ships large
asset volumes, point it at an external tool (TexturePacker, ffmpeg)
invoked by a `package.json` script — no engine involvement needed.

### Multi-threading / worker-based parallelism

Rayon-style parallel system execution.

**Declined for now.** JavaScript's cooperative concurrency model and
the single-threaded-per-context reality mean workers require
explicit `structuredClone` across boundaries. For the games this
engine targets (roguelike + 2D prototypes), single-threaded is plenty.
Revisit if a prototype ships that's genuinely CPU-bound on the main
thread.

---

## Promotion triggers — summary

When any of the below becomes true, open a plan for the matching module.

| Signal | Unblocks |
|---|---|
| Scrolling prototype scoped | `modules/camera` |
| Rotated / scaled sprite in a 2nd prototype | `RenderableDef` extensions |
| 3D prototype scoped | All 3D sibling modules |
| Stacking / ragdoll / vehicle prototype | Rigid-body physics |
| First prototype with sound | `modules/audio` |
| Sprite animation or tween in any prototype | `modules/animation` |
| Second prototype with FX bursts | `modules/particles` |
| Second app with multiple runtime worlds | `modules/scene` |
| Asset volume exceeds Vite import comfort | `modules/asset-loader` |
| Authored tile-grid level in any prototype | `modules/tilemap` |
| AI upgrade or strategy prototype | `modules/pathfinding` |
| Second debug-overlay consumer | `modules/debug` |

Every promotion still runs through the engine extension rule-book
(Path-A or Path-B canon substitution) — this table just catalogs the
likely first signals.
