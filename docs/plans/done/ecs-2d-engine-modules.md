# ECS 2D Engine — Missing Modules

> Umbrella plan covering six modules identified as missing from `@pierre/ecs`
> after auditing the three prototype games (snake, asteroids, platformer).
> Companion to
> [../../roadmap/general-purpose-ecs-roadmap.md](../../roadmap/general-purpose-ecs-roadmap.md)
> and
> [../../roadmap/prototype-games-roadmap.md](../../roadmap/prototype-games-roadmap.md).

## Overview

The prototypes proved that every non-trivial 2D game reimplements the same
six pieces of plumbing. This plan groups them into six modules, specifies
the core-vs-module split, and sequences the work so each module ships
independently with at least one real consumer on day one (Path-B canon rule
from the engine extension rule-book).

**Non-goal:** no changes to `src/ecs/` core. Everything ships under
`packages/ecs/src/modules/*` with the interface-in-core-when-needed pattern
already established by `SpatialStructure` and `TickSource`.

## Core vs. module decision

All six items are **modules**, not core. The core stays limited to:
entity IDs, component/tag stores, queries, scheduler, event bus, tick-runner
ceremony, lifecycle events, deferred destroy. This matches Bevy
(`bevy_ecs` vs `bevy_transform`/`bevy_input`/`bevy_render`), flecs
(core vs addons), and Unity DOTS (packages).

Rationale: Position/AABB/Camera shapes are domain assumptions (2D vs 3D,
integer grid vs continuous). Burying them in core traps future prototypes.
Peer-dep between modules (e.g. `modules/motion` depends on
`modules/transform`) is fine — same pattern as Bevy crates.

## 2D vs. 3D strategy (forward-looking)

When 3D lands, dimension-sensitive modules get **parallel siblings**, not
extensions or renames. Godot/flecs model, not Bevy/Unity.

| Module | 2D (this plan) | 3D (future, if needed) |
|---|---|---|
| transform | `modules/transform` (`PositionDef {x,y}`, `RotationDef {angle}`) | `modules/transform-3d` (`Position3DDef {x,y,z}`, `Rotation3DDef` quaternion) |
| motion | `modules/motion` | `modules/motion-3d` |
| collision | `modules/collision` (AABB, circle) | `modules/collision-3d` (AABB3, sphere, OBB) |
| kinematics | `modules/kinematics` | `modules/kinematics-3d` |
| render | `modules/render-canvas2d` | `modules/render-webgl` / `render-webgpu` |
| camera | `modules/camera` | `modules/camera-3d` |

**Dimension-agnostic** (one module serves both): core, `modules/tick`,
`modules/input`, `modules/lifetime`, and the `SpatialStructure<TPos>`
interface (already `TPos`-generic in core — a future `HashGrid3D` ships as
another backend with zero core change).

Rules:

- **Do not** add `z` to `PositionDef`. Breaks `HashGrid2D`, every query,
  and the 2D contract.
- **Do not** preemptively rename `PositionDef` to `Position2DDef`. In a
  2D-only game, "2D" is noise. Suffix retroactively only if mixed 2D/3D
  games prove it ambiguous.
- A game picks a "stack" by importing the matching modules. Mixed 2.5D
  games import both; nothing forces exclusivity.
- If a third module ever needs to consume "a position-like thing" from
  either stack, promote a `Positionable` interface to core at that point,
  not before.

## Evidence from prototypes

| Module | Snake | Asteroids | Platformer | Roguelike |
|---|---|---|---|---|
| Transform (pos/vel/rot) | pos | pos/vel/rot | pos/vel | pos (existing `PositionDef`) |
| Motion (velocity integrator) | — | ✔ hand-rolled | ✔ hand-rolled | — |
| Collision shapes + narrowphase | — | circle (hand-rolled) | AABB + swept (hand-rolled) | — |
| Kinematics (gravity/grounded) | — | — | ✔ hand-rolled | — |
| Input mapping | ✔ hand-rolled | ✔ hand-rolled | ✔ hand-rolled | ✔ hand-rolled (`src/ui/input.ts`) |
| Render driver + Canvas2D | ✔ hand-rolled | ✔ hand-rolled | ✔ hand-rolled | ✔ hand-rolled (`BaseRenderer` tree) |
| Camera/viewport | — | — | — | (deferred; screen = world today) |

## Requirements (EARS)

| # | Requirement |
|---|-------------|
| R1 | THE SYSTEM SHALL ship each module as a separately-importable entry under `@pierre/ecs/modules/*` with its own default implementation. |
| R2 | THE SYSTEM SHALL keep `src/ecs/` domain-neutral — no module adds files there unless a shared interface is required by more than one module. |
| R3 | WHERE a module defines an interface consumed by other modules, THE SYSTEM SHALL place the interface in `packages/ecs/src/<name>.ts` (alongside `spatial-structure.ts`, `tick-source.ts`) and the default implementation in `packages/ecs/src/modules/<name>/`. |
| R4 | EACH module SHALL ship with at least one real consumer at release (one of the prototypes or the roguelike). |
| R5 | THE SYSTEM SHALL provide TSDoc + a short `packages/ecs/docs/<module>.md` page per module, following the existing docs pattern. |
| R6 | THE SYSTEM SHALL add unit tests for every pure function (intersection helpers, input-state edge detection, world↔screen transforms, velocity integration). |

## Modules

### Module 1 — `modules/transform`

**Components**

- `PositionDef: { x: number, y: number }`
- `VelocityDef: { vx: number, vy: number }`
- `RotationDef: { angle: number }` *(radians; author convention)*

**No systems.** Pure data. The roguelike already has a `PositionDef`; this
plan promotes the prototype's definition as the canonical one and migrates
the roguelike to import from `@pierre/ecs/modules/transform` in a follow-up
(non-blocking).

**Consumer on day one:** all three prototypes + roguelike (migration).

**Canon:** Bevy `Transform`, Godot `Node2D`, Unity `Transform`.

### Module 2 — `modules/motion`

**Systems**

- `makeVelocityIntegrationSystem<TCtx>(options?)` — applies `pos += vel·dt`
  each tick.
- Options: `{ name?, runAfter?, boundary?, onMove? }` where:
  - `boundary?: { mode: 'wrap' | 'clamp'; bounds: { width, height } }` —
    discriminated union; `wrap` yields `[0, w) × [0, h)`, `clamp` yields
    `[0, w] × [0, h]`. Omit for unbounded motion. Covers asteroids'
    toroidal wrap without forcing a separate module.
  - `onMove?: (ctx, id, prev, next) => void` — fires only on net position
    change (post-boundary), so consumers can keep an external spatial
    index (`HashGrid2D`, chunk map) in sync without the motion module
    owning either.

**Depends on:** `modules/transform`.

**Consumer on day one:** asteroids (wrap + HashGrid2D via `onMove`).
Platformer stays on its own sweep-then-resolve integrator until M3
(collision) and M4 (kinematics) land.

**Canon:** Bevy `bevy_transform` integrators, Godot `_physics_process`
velocity update.

### Module 3 — `modules/collision`

**Components**

- `ShapeAabbDef: { w: number, h: number }` *(anchor: top-left; matches
  platformer)*
- `ShapeCircleDef: { radius: number }`

**Pure helpers** (in `modules/collision/shapes.ts`)

```ts
interface Aabb { x: number; y: number; w: number; h: number }
interface Vec2 { x: number; y: number }

aabbVsAabb(a: Aabb, b: Aabb): boolean;
aabbVsAabbSwept(a: Aabb, motionA: Vec2, b: Aabb):
  { hit: boolean; tEntry: number; normal: Vec2 };
circleVsCircle(posA: Vec2, rA: number, posB: Vec2, rB: number): boolean;
aabbVsCircle(a: Aabb, c: Vec2, r: number): boolean;
```

Helpers accept plain `{x,y,w,h}` / `{x,y}` structs; systems are
responsible for composing them from `PositionDef + ShapeAabbDef` or
`PositionDef + ShapeCircleDef` before calling. Keeps the helpers
zero-dependency and unit-testable in isolation.

**Systems**

- `makeTriggerSystem<TCtx, TEvent>({ broadphase, shape, onOverlap })` —
  the pickup/overlap pattern from platformer, generalized.

**Depends on:** `modules/transform`; consumes `SpatialStructure` from core.

**Consumer on day one:** platformer (pickup), asteroids (bullet↔rock).

**Canon:** Bevy `bevy_rapier2d` (broadphase→narrowphase split), flecs
collision addon, Phaser Arcade overlap.

### Module 4 — `modules/kinematics`

**Components**

- `GroundedDef: { onGround: boolean }`

**Systems**

- `makeKinematicsSystem<TCtx>({ gravity, terminalVelocity, broadphase,
  staticTag })` — applies gravity, clamps to terminal velocity, runs
  axis-separated penetration resolution against statics, updates
  `GroundedDef`. (Continuous-sweep queries stay in `modules/collision`
  as `aabbVsAabbSwept` for consumers that need tunneling guarantees.)

**Depends on:** `modules/transform` (Position, Velocity),
`modules/collision` (ShapeAabb, `aabbVsAabb`). The system does its own
`pos += vel * dt` integration, so `modules/motion` is not required —
a consumer can schedule the two independently if they want motion's
bounds/`onMove` features applied to non-kinematic entities.

**Consumer on day one:** platformer.

**Canon:** Phaser Arcade Physics, Godot `CharacterBody2D`, Unity
`CharacterController`. Not a rigid-body physics replacement — this is the
"arcade" layer. Full physics stays speculative under roadmap M8.

### Module 5 — `modules/input`

**Interface** (lives in `packages/ecs/src/input-source.ts`, peer of
`tick-source.ts`)

```ts
type InputRawEvent =
  | { kind: 'down'; code: string }
  | { kind: 'up'; code: string };

interface InputProvider {
  subscribe(handler: (raw: InputRawEvent) => void): () => void;
  dispose(): void;
}
```

**Types**

- `InputMap<TAction extends string>` — `Record<TAction, string[]>` (keys).
- `InputState<TAction>` — `isDown(a)`, `justPressed(a)`, `justReleased(a)`;
  tick-boundary edge detection.

**Default providers** (in `modules/input`)

- `KeyboardProvider` — DOM `keydown`/`keyup` adapter.

**Integration**

- `createInput(map, providers[]) → InputState` returns the state object
  plus an explicit `clearEdges()` method. The consumer wires
  `tickRunner.onTickComplete(state.clearEdges)` (or the equivalent for
  manual tick loops). The factory does **not** self-register — keeping
  the module tick-runner-agnostic means it also works with raw
  `TickSource` consumers, tests, and games that clear edges on a
  different cadence (e.g. fixed-logic-tick rather than render-tick).
- "Tick boundary" = logic tick, not render frame. Games that want
  per-frame edge detection supply an `AnimationFrameTickSource` as the
  clearing source.
- A pre-wired convenience factory can land later if all three prototypes
  converge on the same wiring pattern (Path-A rule of three).

**Consumer on day one:** all three prototypes (replace hand-rolled DOM
listeners). Roguelike migration is a follow-up once the existing
`src/ui/input.ts` + the planned keybinding registry are factored in — see
[../keybinding-system.md](../keybinding-system.md) which becomes a thin adapter
on top of this module.

**Canon:** Bevy `bevy_input`, Unity `InputSystem`, Godot `InputMap`.

### Module 6 — `modules/render-canvas2d` + `AnimationFrameTickSource`

**Ticks** (extending existing `modules/tick`)

- `AnimationFrameTickSource` — variable-rate, RAF-driven. Lives in
  `packages/ecs/src/modules/tick/animation-frame-tick-source.ts`
  alongside `fixed-interval-tick-source.ts` and `manual-tick-source.ts`.
  Canonical name decided: **`AnimationFrameTickSource`**; the
  `VariableTickSource` label in `general-purpose-ecs-roadmap.md` M2 is
  superseded and will be updated in the roadmap-sync task below.

**Render interface** (in `packages/ecs/src/renderer.ts`, peer of other
interface files)

```ts
interface Renderer<TCtx> {
  render(ctx: TCtx): void;
}
```

**Components** (in `modules/render-canvas2d`)

```ts
type RenderableDef =
  | { kind: 'rect'; w: number; h: number; color: string }
  | { kind: 'circle'; radius: number; color: string }
  | { kind: 'sprite'; textureId: string; w: number; h: number };
```

Minimal variant set derived from what the three prototypes actually draw
(asteroids: circles + triangles-as-rects; snake: rects; platformer:
rects). Rotation/scale/opacity added only when a second consumer needs
them (Path-A rule of three); overlay/text passes stay game code.

**Default implementation**

- `Canvas2DRenderer` — queries `PositionDef + RenderableDef`, draws via
  `CanvasRenderingContext2D`.

**Depends on:** `modules/transform`. Camera integration deferred to
Module 7.

**Consumer on day one:** asteroids + snake (both reduce `render.ts` to
data). Platformer uses `Canvas2DRenderer` + its own custom overlay pass.
Roguelike stays on `BaseRenderer` — no migration forced.

**Canon:** Pixi (scene graph), Phaser (GameObjects), LÖVE (love.graphics),
Godot `CanvasItem`.

### Module 7 — `modules/camera`

**Components**

- `CameraDef: { x, y, zoom, rotation, viewportW, viewportH }`

**Pure helpers**

- `worldToScreen(cam, world) → screen`
- `screenToWorld(cam, screen) → world`

**Systems** (optional factories)

- `makeFollowCameraSystem({ targetTag, deadzone? })`.

**Depends on:** `modules/transform`. Consumed by
`modules/render-canvas2d` (optional — renderer uses identity transform if
no camera).

**Consumer on day one:** a new prototype or a follow-up to platformer that
scrolls beyond viewport. **Deferral rule:** M7 ships only when a real
consumer is scoped. If modules M1–M6 complete before such a consumer
appears, pause M7 planning — do not start speculative work. Planning
resumes when a prototype or game feature is written down that needs it.

**Canon:** Bevy `Camera2dBundle`, Godot `Camera2D`, Phaser `Cameras`.

## Sequencing

Modules 1–6 are the core set. Module 7 (camera) waits for a real consumer.

```
M1 transform ──┬── M2 motion ──┬── M4 kinematics
               └── M3 collision ┘
M5 input   (independent)
M6 render  (depends on M1)
M7 camera  (depends on M1; deferred)
```

Recommended order, each shippable independently:

1. **M1 transform** — tiny, unblocks everything else.
2. **M5 input** — highest duplication pain; independent of the rest.
3. **M6 render + AnimationFrameTickSource** — second-highest duplication
   pain; depends only on M1.
4. **M2 motion** — unblocks prototypes' integrators.
5. **M3 collision** — AABB/circle helpers + trigger system.
6. **M4 kinematics** — combines M2 + M3.
7. **M7 camera** — when a prototype needs it.

Each module ships with: migration of the prototype(s) that consume it, a
`packages/ecs/docs/<module>.md` page, unit tests, and an update to this
plan ticking the checkbox.

## Tasks

### Per-module checklist (applies to each)

- [ ] Add `packages/ecs/src/modules/<name>/` with source + tests. Prefer
      splitting components across sibling files when the module ships
      more than one component (transform's `position.ts`/`velocity.ts`/
      `rotation.ts` pattern); use a single file when the module is a
      component + system pair (lifetime's `lifetime.ts` pattern).
- [ ] Add interface file in `packages/ecs/src/` if shared (modules 5 and 6).
- [ ] No `package.json` `exports` edit is needed — the existing
      wildcard `"./modules/*": "./src/modules/*/index.ts"` already
      covers every new module. Only touch `package.json` if the module
      needs an additional top-level subpath.
- [ ] Add `packages/ecs/docs/<module>.md` following existing doc style.
- [ ] Migrate at least one prototype to consume the module.
- [ ] Run `npm test` + `npm run build` at repo root and per-example.
- [ ] Tick the module below.

### Modules

- [x] M1 — `modules/transform` (Position, Velocity, Rotation)
- [x] M5 — `modules/input` (InputMap, InputState, KeyboardProvider,
      InputProvider interface)
- [x] M6 — `modules/render-canvas2d` + `AnimationFrameTickSource` +
      `Renderer` interface
- [x] M2 — `modules/motion` (velocity integrator + boundary options)
- [x] M3 — `modules/collision` (shapes, narrowphase helpers, trigger
      system)
- [x] M4 — `modules/kinematics` (gravity, grounded, swept resolution)
- [ ] M7 — `modules/camera` *(deferred — Path-B: ship with first consumer)*

### Roadmap sync

- [x] Update `docs/roadmap/general-purpose-ecs-roadmap.md` Module Catalog
      to reflect the new M1–M7 layout (currently numbered differently and
      conflates arcade-physics with full physics).
- [x] Rename `VariableTickSource` → `AnimationFrameTickSource` in the
      roadmap's M2 table to match this plan.
- [x] Cross-link this plan from the roadmap's Step 6 section.

### Follow-ups (out of scope for this plan)

- [x] Migrate roguelike `PositionDef` to `@pierre/ecs/modules/transform`.
- [x] Refactor snake `main.ts` to use `TickRunner` (docs/example gap noted
      in the audit; independent of the module work). Also applied to
      asteroids and platformer for consistency.
- [x] ~~Refactor `src/ui/input.ts` + keybinding-system plan to sit on
      `modules/input`.~~ Deferred — the shipped `createInput` is poll-based
      and shaped for real-time games; turn-based roguelike input is
      event-driven with action payloads and modifier-aware mapping. Logged
      in `docs/roadmap/ecs-module-backlog.md` as a future event-mode
      variant of `modules/input`. Promote per the engine's
      ≥2-real-consumer rule.

## Risks

- **Scope creep into full physics.** Explicitly bounded by Module 4's
  "arcade, not rigid-body" scope. If a prototype needs rigid-body, spawn a
  new plan — don't grow M4.
- **Premature abstraction on Transform.** Keep `Position` 2D; 3D is a
  separate `Position3D` in a future `modules/transform-3d`. Do not
  genericize on `TPos` in `modules/transform` itself.
- **Interface proliferation.** Only create an interface file in core when
  a second module has to consume it. Modules 2, 3, 4, 7 are consumer-only
  — no new core interfaces.

## Review

- [ ] runSubagent review pass on the first shipped module.
- [ ] runSubagent review pass on this plan's sequencing once M1–M3 land.
