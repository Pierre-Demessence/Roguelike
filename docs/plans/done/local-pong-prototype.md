# Local Pong Prototype — Rung 8

Rung 8 in [prototype-games-roadmap.md](../roadmap/prototype-games-roadmap.md):
a tiny local-multiplayer Pong example that proves `@pierre/ecs` can host
player-scoped input with stable player identity, without changing the
engine package.

## Assumption under test

Previous rungs used one logical player and one shared input stream.
Rung 8 breaks that by introducing two simultaneous players with
different bindings and separate scores held as game-level state rather
than entity components.

The example should prove:

- multiple player-scoped input states can coexist cleanly on top of the
  existing input module,
- ECS systems can consume player identity from the example state rather
  than from engine-global singletons,
- no edits to `packages/ecs/src/**` are needed.

## Non-goals

- Online play, rollback, deterministic lockstep, or any network layer.
- Menus, audio, polish, or configurable bindings.
- AI opponents or particle effects.
- A reusable multiplayer-input module inside the engine. One example is
  not enough to promote a consumer pattern into `@pierre/ecs`.

## Plan

- [x] Create plan doc (this file).
- [x] Scaffold `packages/ecs/examples/local-pong/` (`package.json`,
      `tsconfig.json`, `vite.config.ts`, `index.html`).
- [x] Add `src/main.ts` exporting `start(container)` and clean teardown.
- [x] Define example-local components for paddles, ball, bounds, and
      score ownership only where entity data is actually useful.
- [x] Keep score as game state resource (`state.scores`) rather than a
      score component on entities.
- [x] Implement two player-scoped input maps with stable identities:
      player 1 on `W/S`, player 2 on `ArrowUp/ArrowDown`, restart on `R`.
- [x] Implement fixed-tick paddle movement and ball motion with wall,
      paddle, and goal resolution.
- [x] Reset ball direction after each score and stop the match at 11.
- [x] Render the court, paddles, ball, center line, score, and winner on
      a single canvas with a small DOM hint.
- [x] Register the example in `packages/ecs/examples/hub/`.
- [x] Update `packages/ecs/examples/README.md` and
      `docs/roadmap/prototype-games-roadmap.md` to mark Rung 8 landed.
- [x] Write `packages/ecs/examples/local-pong/POSTMORTEM.md`.
- [x] Run `npm run build -w @pierre/ecs-example-local-pong`.
- [x] Run `npm run build -w @pierre/ecs-example-hub`.
- [x] Run peer review until no actionable findings remain.

## Success criteria

- Two human players can play Pong on one keyboard.
- Each paddle is driven by its own input state tied to player identity.
- Score increments to 11 and displays a winner.
- Restart resets the match after game over.
- Zero edits to `packages/ecs/src/**`.
- The example launches from the examples hub and builds cleanly.
