---
title: Snake Prototype (Rung 1)
created: 2026-04-20
status: draft
priority: medium
tags: [ecs, prototype, snake, validation]
related:
  - docs/roadmap/prototype-games-roadmap.md
  - docs/roadmap/general-purpose-ecs-roadmap.md
  - packages/ecs/examples/README.md
  - packages/ecs/docs/extending-the-engine.md
---

# Snake Prototype (Rung 1)

First prototype on the
[prototype-games-roadmap ladder](../roadmap/prototype-games-roadmap.md#rung-1--snake).
Lives at `packages/ecs/examples/snake/`.

## Goal

Build a minimal Snake that imports `@pierre/ecs` **byte-identical** and
proves the engine works without edits for a non-roguelike consumer. The
primary engine surface under test is the **tick model** — Snake needs a
game-tick rate (e.g. 8 Hz) decoupled from the render-frame rate (60 Hz),
which is the first real test of `TickSource` outside the manual
`ManualTickSource` currently used by the roguelike.

Per rule R1 in the roadmap: **if the engine needs a change, stop the
prototype, land the change through a plan/review loop, resume.** This
plan explicitly tracks any engine gaps that surface.

## Non-Goals

- Menus, scores, high-score storage, audio, themes.
- Multiple difficulty levels.
- Mobile / touch controls (keyboard only).
- Save/load, settings.
- Any rendering optimizations (hot path is trivially small).
- Tests. Rule R3: examples are validated by "does it run?" + the
  postmortem. Engine regressions are caught by the engine's own tests.

## Success Criteria

- [ ] `npm run dev -w @pierre/ecs-example-snake` serves a playable Snake.
- [ ] `npm run build -w @pierre/ecs-example-snake` passes (adds ~one line
      to CI contract per R-section of the roadmap).
- [ ] App code is < 300 lines (roadmap target for Rung 1).
- [ ] Zero edits to `packages/ecs/src/` — OR every edit has its own
      landed plan + commit before the prototype resumes.
- [ ] `POSTMORTEM.md` written after it works: what was missing, what was
      awkward, what was surprising. Feeds back into the audit archive
      and the general-purpose roadmap.

## Engine Surface Under Test

Expected usage:

- `EcsWorld` — components + tags + query.
- `Scheduler` — run systems in order each game tick.
- `@pierre/ecs/modules/tick` — `ManualTickSource` initially (driven by
  `setInterval`), or a new `FixedTickSource` if the interval logic feels
  engine-worthy (see "Expected engine gaps" below).
- `HashGrid2D` (`enableSpatial(def)`) — integer grid occupancy check for
  snake-body-vs-head collision and food-vs-head pickup.
- `EventBus` — `AppleEaten`, `GameOver` within the prototype (session-level).

**Explicitly NOT used** (these are roguelike-specific, not engine):

- `modules/turn-based/turn-cycler` — Snake isn't turn-based; there's one
  agent, player-controlled.
- Game-side `ActionQueue` / `PlayerActionSystem` — Snake reads input
  directly inside a system.
- `EntityTemplate` — overkill for a 10-line spawn.

## Expected Engine Gaps (predictions — postmortem will confirm)

Listed as predictions; each becomes either a new engine plan or a
postmortem note.

1. **Fixed-rate tick source.** Snake wants `setInterval(tick, 125)` or
   `requestAnimationFrame` with an accumulator. `ManualTickSource` works
   for the first draft (the setInterval callback calls `tickSource.tick()`),
   but we may discover a `FixedIntervalTickSource` belongs in
   `modules/tick/`. Decision point: if the prototype code has ≥ 10 lines
   of accumulator/interval plumbing that another prototype (Asteroids)
   would duplicate, lift to `modules/tick/`.
2. **Render-frame separation.** Snake renders every RAF but ticks at a
   lower rate. The engine currently bundles render as a system in the
   tick pipeline. May need to split "tick systems" from "render systems"
   — or the prototype simply pulls rendering out of the `Scheduler` and
   runs it in its own RAF loop. Postmortem to decide.
3. **Input handling.** Keyboard state tracking has no engine primitive
   today (the roguelike reads keys directly in UI code and pushes actions
   into a game-specific queue). A thin `modules/input/` is speculated for
   M3 of the general-purpose roadmap; Snake will reveal whether it's
   warranted.

## Implementation Steps

- [x] **Prerequisite**: add npm workspaces to the root `package.json`:

      ```jsonc
      "workspaces": ["packages/*", "packages/ecs/examples/*"]
      ```

      Verify `npm install` still works, no regressions to the existing
      roguelike scripts. **Verified**: `npm install` clean, `npm run
      build` 200.93 kB gzipped bundle, `npm test` 755/755 pass.

- [ ] Create `packages/ecs/examples/snake/` folder skeleton per
      [prototype-games-roadmap.md § Prototype Template](../roadmap/prototype-games-roadmap.md#prototype-template):
      - `package.json` (`@pierre/ecs-example-snake`, deps: `@pierre/ecs: *`, vite, typescript)
      - `index.html` (root div + module script calling `start()`)
      - `vite.config.ts` (minimal)
      - `tsconfig.json` (extends root)
      - `src/main.ts` (exports `start(container): () => void`)
      - `src/components.ts` (example-local components)

- [ ] Wire the basic world:
      - Components: `Position {x,y}`, `Direction {dx,dy}`, `SnakeBody {index}`,
        `FoodTag`, `SnakeHeadTag`.
      - `enableSpatial(PositionDef)` for occupancy queries.
      - Events: `AppleEaten`, `GameOver`.

- [ ] Systems (registered with a `Scheduler`):
      - `InputSystem` — read queued direction (from keyboard listener in
        `start()`), update head's `Direction`. No 180° turns.
      - `MovementSystem` — move head by `Direction`, shift body segments
        one step along head's previous path. Use `world.move(id, x, y)`
        for spatial index sync.
      - `CollisionSystem` — if head position matches a `SnakeBody` OR
        out-of-bounds, emit `GameOver`. If head matches `FoodTag`, emit
        `AppleEaten` + queue destroy of food + queue spawn of new body
        segment.
      - `FoodSpawnerSystem` — on `AppleEaten`, spawn food at random
        unoccupied cell (use spatial `queryAt` — first real validator
        of the Iterable contract on a non-roguelike caller).
      - `RenderSystem` — 2D canvas draw: clear, draw all snake segments,
        draw food. Runs every RAF (not every tick).

- [ ] Tick driver:
      - Try `ManualTickSource` + `setInterval(() => ticks.tick(), 125)`
        first. Render via `requestAnimationFrame` in `start()`.
      - If interval accumulator logic feels out-of-place (prediction #1),
        stop and land a new engine plan for a fixed-step tick source.

- [ ] Game-over handling:
      - On `GameOver` subscriber, set a local `stopped` flag, halt tick
        interval, render a "Game Over — press R" overlay. `R` restarts
        by tearing down the world and calling the app's internal
        `spawnInitialWorld()` again.

- [ ] Teardown:
      - `start()` returns a function that clears the interval, cancels
        the RAF, removes keyboard listeners, and clears the canvas.
      - Verify cleanup by repeatedly calling `start()` / `teardown()` in
        the browser console — no leaked listeners, no accumulating
        intervals.

- [ ] Write `POSTMORTEM.md` — mandatory per rule R5.

- [ ] Update `packages/ecs/examples/README.md`: flip "Empty" status,
      add Snake to the Layout diagram's first entry (already stubbed),
      add a CI line if relevant.

- [ ] Validate: `npm run build -w @pierre/ecs-example-snake` and
      `npm run build` (top-level, confirm roguelike still builds).

- [ ] Peer-review via `runSubagent` per pierre-workflow.

## Risk Table

| Risk | Mitigation |
|---|---|
| `@pierre/ecs` exports don't cover what the prototype needs (e.g. no public path to `HashGrid2D`, no `Scheduler` export) | Already exported per current barrel; verify before starting by grepping for each required import. If anything is missing, it's an engine fix, separate plan, separate commit. |
| npm workspaces break existing roguelike scripts | Run full `npm test`, `npm run build`, `npm run dev` of the roguelike before and after adding `"workspaces"`. Keep a clean backout path (revert the one-line change). |
| Vite version mismatch between root and example | Pin the example's `vite` and `typescript` versions to the root's. The root `package.json` already uses `vite ^8.0.3` + `typescript ~5.9.3`. |
| `ManualTickSource` driven by `setInterval` drifts or accumulates lag | Acceptable for Snake — it's playable even with 20 ms drift. If drift is annoying enough to feel wrong, that's a signal a real fixed-step tick source belongs in `modules/tick/`. |
| Rendering stuttering because `RenderSystem` runs per-tick not per-frame | Prediction #2 — expected. First-draft solution: don't register render as a system; have `start()` own the RAF loop and call `renderer.draw(world)` directly. |
| Prototype drifts into "cool snake game" (menus, themes, growing difficulty) | Strict < 300 LOC budget. Any line over 300 requires either cutting something else or documenting why in the postmortem. |

## Open Questions (resolved)

1. **Board size / tile size** — 20×20 grid, 20 px/cell = 400×400 canvas.
2. **Speed curve** — constant 125 ms/tick (8 Hz). No acceleration.
3. **Colors** — green snake, red food, black background. No theme system.
4. **Who owns the RAF loop?** `start()` owns the RAF and calls
   `renderer.draw(world)` directly. `RenderSystem` is not registered with
   the `Scheduler`. This matches the roadmap's "render separated from
   tick" guidance and keeps the `Scheduler` logic-only.

## Commit Plan

**Two commits**:

1. `chore: add npm workspaces` — one-liner in root `package.json` plus
   verification that the roguelike still builds/tests. Small, reversible,
   independent.
2. `feat(examples): add snake prototype (Rung 1)` — the entire example
   folder + `POSTMORTEM.md` + `packages/ecs/examples/README.md` status
   flip.

If engine changes are required mid-stream (prediction #1 or #3), they
become additional commits between (1) and (2), each with their own plan
file under `docs/plans/` per
[packages/ecs/docs/extending-the-engine.md](../../packages/ecs/docs/extending-the-engine.md).

## Related

- [docs/roadmap/prototype-games-roadmap.md](../roadmap/prototype-games-roadmap.md) — the ladder.
- [packages/ecs/examples/README.md](../../packages/ecs/examples/README.md) — example folder rules.
- [packages/ecs/docs/extending-the-engine.md](../../packages/ecs/docs/extending-the-engine.md) — the promotion rules for any engine gap found.
- [docs/roadmap/general-purpose-ecs-roadmap.md](../roadmap/general-purpose-ecs-roadmap.md) — the target layering this prototype validates.
