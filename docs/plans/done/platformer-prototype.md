---
title: Platformer Prototype — rung 3 @pierre/ecs example
created: 2026-04-20
status: done
priority: medium
tags: [ecs, examples, prototype, platformer, physics, aabb]
related:
  - docs/roadmap/prototype-games-roadmap.md
  - packages/ecs/docs/extending-the-engine.md
  - docs/plans/done/asteroids-prototype.md
  - docs/plans/done/snake-prototype.md
---

# Platformer Prototype (rung 3)

## Goal

Third `@pierre/ecs` consumer example. First **physics** prototype. Success
= a playable "cube on platforms with coins" sandbox whose gameplay code
lives entirely in `packages/ecs/examples/platformer/**`, with the engine's
reusability confirmed or specific gaps documented.

## Why this one (vs rung 4/5/6)

- **Physics is the hardest pre-3D axis.** Gravity + AABB collision
  resolution forces a minimal physics module inside the consumer. If
  the engine can host it cleanly, engines after this rung only need
  *scale* (rung 4) or *different tick sources* (rung 5/6), both of
  which are simpler than "write a solver."
- **Static vs dynamic entity distinction** is a new structural
  assumption. Platforms never move; the player does. Exercises whether
  the engine needs to care about that distinction (it shouldn't).
- **AABB broadphase**, not point queries. Third consumer of `HashGrid2D`
  after Snake (point) + Asteroids (point). Rule of Three bar for
  extent-aware spatial queries.
- **Asteroids already bumped cellSize projection to the 1-consumer
  bar**; platformer adds a second continuous-space consumer, likely
  pushing that gap to promotion.

## Scope (proposed — confirm with user)

**In scope:**
- Single screen, fixed camera (no scrolling).
- One player character (colored cube).
- ~5-8 static platforms forming a simple level.
- Gravity + jump with one-button input.
- AABB collision resolution (separate axes, X then Y).
- ~5 coins to collect. Counter in HUD.
- Reset on fall-out-of-world.

**Out of scope** (defer or skip):
- Enemies, hazards, death state.
- Scrolling camera, level loading from data.
- Coyote time / jump buffering / variable jump height (unless trivial).
- Particles, sound, polish.

**Target: ~800 LOC of gameplay code** (roadmap prescribed).
**Target: zero `@pierre/ecs` edits**. If something forces an engine edit,
STOP and document in POSTMORTEM — that IS the rung finding.

## Engine primitives exercised (expected)

New vs Asteroids:

- **AABB component** — `{ w, h }` half-extents or full extents.
- **Static vs Dynamic tags** — `StaticBodyTag`, `DynamicBodyTag`.
- **Gravity as a system** — constant acceleration on dynamics only.
- **Collision resolution system** — sweep old→new position, resolve
  against statics, separate axes, set `onGround` flag for jump logic.
- **Jump gated by ground contact** — input system reads a grounded
  state, applies impulse.
- **AABB broadphase via `queryNear` with padded bounds** — same
  `HashGrid2D` as Asteroids but with extent-aware insertion.

Reused:

- `EcsWorld`, `ComponentStore`, `TagStore`, `Scheduler.runAfter`,
  `EventBus`, `ManualTickSource`, `queueDestroy`, `cellOf` /
  `wrap` idioms from Asteroids.

## Spatial strategy (key decision)

Three options, ranked:

**Option A (recommended): reuse `HashGrid2D` with AABB expansion.**
When adding a static platform to the grid, add the entity ID to *every*
cell its AABB overlaps. Lookup returns all candidates that could
intersect the query AABB. Simple, no engine edit required.

- Pros: zero engine change; same pattern Asteroids used with a tweak.
- Cons: consumer owns cell-expansion logic (more boilerplate, reinforces
  rung-2 finding).

**Option B: build a simple uniform grid in the consumer, skip `HashGrid2D`.**
Since the world is small and fully static-known, a pre-baked
cell→entities[] for platforms is fine.

- Pros: simpler; clear separation of "static grid" vs "dynamic
  proximity" problems.
- Cons: doesn't exercise engine spatial at all.

**Option C: write a `SpatialAabb2D` as a new module in the engine.**
Block the prototype until the engine has real AABB support.

- Pros: cleanest; correct long-term.
- Cons: violates "prototype first, promote when Rule of Three hits."

**Choice: Option A.** Reinforces the rung-2 cell-projection finding
(same boilerplate appears in a third consumer) and makes the engine
gap undeniable. POSTMORTEM will document the spill-over.

## Physics strategy

Classic platformer solver, minimum viable:

1. **Integrate** velocity on dynamics: `pos += vel * dt`.
2. **Apply gravity** to `vel.vy` on dynamics.
3. **Collide X axis**: move X, resolve overlap with statics by pushing
   back on X only. Clear `vel.vx` on contact.
4. **Collide Y axis**: move Y, resolve overlap. Clear `vel.vy` on
   contact. Set `grounded` = true if the contact was from above.
5. **Input**: read left/right keys → set `vel.vx`. Read jump key + if
   `grounded` → `vel.vy = -JUMP_IMPULSE`, `grounded = false`.

This is ~60 lines. No substepping, no continuous collision — platforms
are ≥ player size so tunneling won't happen at reasonable speeds.

## File layout

Mirror Asteroids:

```
packages/ecs/examples/platformer/
  package.json
  tsconfig.json
  vite.config.ts
  index.html
  src/
    components/
      position.ts         (float {x, y} — top-left of AABB)
      velocity.ts         ({vx, vy})
      aabb.ts             ({w, h})
      grounded.ts         ({onGround: boolean})
      coin-value.ts       ({score: number})
      tags.ts             (PlayerTag, StaticBodyTag, DynamicBodyTag, CoinTag)
      index.ts
    systems/
      input.ts            (L/R sets vx; jump applies impulse if grounded)
      physics.ts          (gravity → integrate → collide X → collide Y)
      pickup.ts           (player-vs-coin AABB overlap → collect)
      index.ts
    game.ts               (GameState, constants, makeWorld, spawners, level layout)
    render.ts             (platforms as rects, player as rect, coins as dots, HUD)
    main.ts               (start())
  POSTMORTEM.md
```

One fewer system than Asteroids (physics folds gravity + integrate +
collide into one). Three total systems.

## Constants (starting values)

```ts
const SCREEN_W = 800;
const SCREEN_H = 600;
const CELL_SIZE = 64;
const GRAVITY = 1200;       // px/s²
const MOVE_SPEED = 240;     // px/s
const JUMP_IMPULSE = 520;   // px/s (upward)
const PLAYER_W = 24;
const PLAYER_H = 32;
const COIN_SIZE = 14;
const RESPAWN_Y = 700;      // fall past this → reset
```

Level (simple, hand-coded):
- Ground platform spanning full width at y=540.
- 3-4 floating platforms at varied heights.
- 4-5 coins positioned to require jumping.

## System order

```
input → physics → pickup
```

`pickup` after `physics` so it sees resolved positions.

## Implementation Checklist

- [x] Scaffold `packages/ecs/examples/platformer/` with package.json + vite + tsconfig + index.html.
- [x] Create components (position, velocity, aabb, grounded, coin-value, tags + barrel).
- [x] Create `game.ts`: GameState, constants, makeWorld, spawners (player, platform, coin), spawnLevel helper, resetGame.
- [x] Implement `input.ts`: L/R → vx, jump applies impulse if grounded, resets grounded flag per frame as needed.
- [x] Implement `physics.ts`: gravity → integrate → collide X → collide Y → update grounded.
- [x] Implement `pickup.ts`: player AABB vs coin AABB → despawn + score.
- [x] Wire `main.ts`: canvas, scheduler, tickSource, input listeners, render loop, fall-out detection → resetGame.
- [x] Implement `render.ts`: platforms (gray rects), player (colored rect), coins (yellow dots), HUD (score + jump hint).
- [x] Verify build.
- [x] Browser smoke test: move, jump, land on platforms, collect coins, fall → respawn.
- [x] Write `POSTMORTEM.md` — engine strengths, frictions (esp. AABB-in-HashGrid2D boilerplate reinforcing rung-2 finding), physics-as-app-code datapoint.
- [x] Peer review via `runSubagent` (read-only, no askQuestions).
- [x] Update `packages/ecs/examples/README.md` (rung 3 landed).
- [x] Tick this checklist; move plan to `docs/plans/done/`.
- [x] Validate: roguelike builds, 755 tests pass, eslint clean.

## Commit plan

Single commit:

```
feat(ecs/examples): platformer prototype (rung 3)
```

Body: what shipped, physics-as-app-code finding, cell-projection
reinforcement, validation numbers.

## Expected POSTMORTEM findings

Before building (predictions to verify):

1. **AABB broadphase reinforces the rung-2 cell-projection finding.**
   Now it's per-static expansion (every cell the AABB overlaps) *plus*
   continuous-to-cell projection. Two consumers with the same
   boilerplate → promotion bar firmly met.
2. **Physics solver as app code works fine.** ~60 LOC, no engine
   support needed. Confirms the roadmap's "M7 Physics is optional/
   pluggable" stance.
3. **Static vs dynamic distinction is handled purely via tags.** The
   engine doesn't need to know about it. Good datapoint for M-next
   scope — *don't* add first-class static bodies.
4. **Grounded state as a component** is mildly awkward (set by physics,
   read by input). Or: make `grounded` a field on `GameState`, not a
   component. Postmortem should argue whichever feels less contrived.
5. **No need for M2 Time yet** — the same `dtMs` on `GameState` pattern
   from Asteroids scales to physics. Three consumers with hand-rolled
   dt suggests `GameState.dtMs` is *the* pattern; engine should not
   fight it.
