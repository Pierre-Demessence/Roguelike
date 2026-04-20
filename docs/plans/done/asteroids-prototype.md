---
title: Asteroids Prototype — rung 2 @pierre/ecs example
created: 2026-04-20
status: done
priority: medium
tags: [ecs, examples, prototype, asteroids, continuous-space]
related:
  - docs/roadmap/prototype-games-roadmap.md
  - packages/ecs/docs/extending-the-engine.md
  - docs/plans/done/snake-prototype.md
---

# Asteroids Prototype (rung 2)

## Goal

Second `@pierre/ecs` consumer example. First **continuous-space** game in
the ladder. Success = a playable Asteroids clone whose gameplay code lives
entirely in `packages/ecs/examples/asteroids/**`, with the engine's
reusability confirmed or a specific gap documented.

## Why this one (vs any other second prototype)

Snake proved the engine works for the same genre as the roguelike
(integer-grid, turn-ish). Asteroids stress-tests a different axis:

- **Continuous positions** — exercises whether `HashGrid2D` (integer-only)
  is reusable outside grid games, or whether it needs generalization.
- **Real-time physics** — velocity, acceleration, rotation. Snake has
  none of these.
- **Entity churn** — bullets spawn/expire, rocks split. Exercises
  `queueDestroy` + lifecycle under real entity flux, not just the
  "eat food" one-shot pattern.
- **Pairwise collision** — first driver for `queryNear`.

Per [extending-the-engine.md](../../../packages/ecs/docs/extending-the-engine.md):
Rung 2 is when the generalize-vs-accept decision on spatial lands.

## Scope (agreed)

- Ship, rocks (3 split tiers), bullets, screen-wrap, collisions.
- Game Over + R to restart.
- Canvas 2D with `ctx.rotate()` for the ship.
- Controls: ArrowLeft/Right rotate, ArrowUp thrust, Space fire.
- Momentum physics (velocity accumulates; thrust adds; no drag — classic).
- Target: ~400–500 LOC gameplay code.
- Target: **zero @pierre/ecs edits**. If something forces an engine edit,
  STOP and document in POSTMORTEM — that IS the rung finding.

## Non-goals

- Progressive waves, UFO, particles, sound, powerups.
- WebGL.
- Generalizing `HashGrid2D` for continuous positions (see Spatial below).

## Engine primitives exercised (expected)

New vs Snake:

- **Velocity + rotation components** (not just Direction).
- **Continuous positions** — `{x, y}: number`, not integer.
- **Ad-hoc spatial backend** — build a `HashGrid2D` with custom cellSize,
  manage updates manually (do NOT call `enableSpatial`). This proves that
  `HashGrid2D` is usable outside the auto-sync path.
- **queryNear** for collision broadphase (first real consumer).
- **Lifetime component** for bullets; despawn via `queueDestroy`.
- **Entity churn pattern** — spawn-on-input, destroy-on-lifeout, split-on-collide.

Reused from Snake:

- `EcsWorld`, `ComponentStore`, `TagStore`, `Scheduler.runAfter`,
  `EventBus<T>`, `ManualTickSource`, `queueDestroy` + `flushDestroys`.

## Spatial strategy (decided)

Continuous positions can't key into `HashGrid2D` directly — string keys
`"${x},${y}"` would be unique per float, making every lookup a miss.

**Approach**: skip `enableSpatial`. Instantiate a `HashGrid2D` directly.
Each tick, the movement system computes each entity's current cell as
`Math.floor(x / CELL_SIZE), Math.floor(y / CELL_SIZE)` and calls
`grid.move(id, oldCell, newCell)` only when the cell key changes. The
grid stores integer cell keys; entity positions remain continuous floats.

`queryNear(cell, radiusInCells)` then returns cell-level candidates;
collision system filters to precise circle-vs-circle.

**Why not use `enableSpatial`**: its subscriber pattern assumes position
writes are already snapped to grid cells. A wrapping ComponentDef that
transparently floors could paper over it, but that leaks spatial concerns
into the position component. Better: show a clean example of "BYO spatial
index when you need it".

**Documented limitation for POSTMORTEM**: the cell-key truncation is
manual boilerplate. A generalized `HashGrid2D<TPos>({cellSize, project})`
would absorb it. This is the rung-2 finding to record — not a blocker
for shipping the prototype.

## File layout

Mirror Snake's:

```
packages/ecs/examples/asteroids/
  package.json
  tsconfig.json
  vite.config.ts
  index.html
  src/
    components/
      position.ts         (float {x, y})
      velocity.ts         ({vx, vy})
      rotation.ts         ({angleRad})
      radius.ts           ({r} — for collision)
      lifetime.ts         ({remainingMs})
      tags.ts             (ShipTag, RockTag, BulletTag)
      index.ts
    systems/
      input.ts            (read keys → rotate/thrust/fire intents)
      thrust.ts           (apply acceleration from ship input state)
      movement.ts         (integrate velocity + wrap + update spatial)
      lifetime.ts         (decrement + queueDestroy when expired)
      collision.ts        (queryNear + filter + emit CollisionEvent)
      index.ts
    game.ts               (GameState, constants, world/entity helpers)
    render.ts             (clear + draw ship triangle + rock polygons + bullets)
    main.ts               (start())
    POSTMORTEM.md
```

## Constants (starting values; tune during play)

```ts
const SCREEN_W = 800;
const SCREEN_H = 600;
const CELL_SIZE = 64;           // spatial grid cell
const SHIP_ROT_RAD_PER_S = 3.5;
const SHIP_THRUST = 120;        // px/s²
const BULLET_SPEED = 420;       // px/s
const BULLET_LIFE_MS = 900;
const FIRE_COOLDOWN_MS = 180;
const ROCK_TIERS = [
  { r: 40, spawnChildren: 2, childTier: 1, score: 20 },
  { r: 22, spawnChildren: 2, childTier: 2, score: 50 },
  { r: 12, spawnChildren: 0, childTier: -1, score: 100 },
];
const ROCKS_INITIAL = 4;
```

## System order

```
input → thrust → movement → lifetime → collision
```

Collision last so it sees end-of-tick positions. `runAfter` used to
express the dependency explicitly.

## Implementation Checklist

- [x] Scaffold `packages/ecs/examples/asteroids/` with package.json + vite + tsconfig + index.html.
- [x] Create components (position, velocity, rotation, radius, lifetime, tags).
- [x] Create `game.ts` with `GameState`, constants, `makeWorld`, entity spawners (ship, rock, bullet).
- [x] Implement systems (input, thrust, movement, lifetime, collision). (Thrust folded into input system — one less file, same behaviour.)
- [x] Wire `main.ts`: canvas, scheduler, tickSource, input listeners, render loop.
- [x] Implement `render.ts`: ship triangle with ctx.rotate, rocks, bullets, HUD score + Game Over overlay.
- [x] Verify build (asteroids + roguelike both clean).
- [x] Browser smoke test: ship rotates, thrusts, bullets fire, rocks split (score 70 observed), wrap works, collision ends game, R restarts.
- [x] Write `POSTMORTEM.md` — engine strengths, frictions (esp. spatial cell-keying boilerplate), predicted follow-up engine work.
- [x] Peer review via `runSubagent` — no code edits, no askQuestions.
- [x] Update `packages/ecs/examples/README.md` (marked rung 2 landed).
- [x] Tick this checklist; move plan to `docs/plans/done/`.
- [x] Validate: roguelike builds, 755/755 tests pass, eslint clean (no new errors).

## Commit plan

Single commit (mirror Snake):

```
feat(ecs/examples): asteroids prototype (rung 2)
```

Body: what shipped, what was exercised, what the rung taught us
(especially the cellSize boilerplate finding), validation numbers.

## Expected POSTMORTEM findings

Before building (predictions to verify):

1. Spatial cell-keying is manual boilerplate → **generalize `HashGrid2D`**
   with `{cellSize, project}` options in a follow-up engine commit.
2. Rotating + thrusting the ship is ~10 lines. `ctx.rotate` works fine.
   No engine need.
3. Bullet-lifetime-via-component works cleanly with `queueDestroy`.
   No engine need.
4. Collision broadphase via `queryNear` is exactly the use case that
   method was added for in M1. Confirmation, not gap.
5. Three-tier rock splitting uses `spawnChildren` as pure gameplay code.
   Event bus not needed for this (direct call is fine); noted as a
   "event bus is optional" datapoint.

If predictions are wrong, the POSTMORTEM captures **what actually
happened**, not these.
