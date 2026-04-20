---
title: Turn Cycler Utility
created: 2026-04-17
completed: 2026-04-20
status: done
priority: low
tags: [ecs, architecture, turn-based, module-layering]
---

# Turn Cycler (audit B5) ✅ DONE

Extract `Game.advanceTurn` / `allControlledEntitiesActed` /
`getActiveEntityId` into a reusable utility parameterized by three tag
defs. Independent of B4 / M2 — no shared code path.

## Status

**Done.** Landed as an opt-in module at
`packages/ecs/src/modules/turn-based/turn-cycler.ts`, exported via
`@pierre/ecs/modules/turn-based`. See `docs/plans/ecs-engine-audit.md` §B5 for
implementation notes.

## Outcome vs. draft options

Draft proposed three locations (A: game layer, B: opt-in turn-based
module in the engine, C: standalone package). The draft recommended
Option A as YAGNI-minimal. During review the user pushed back,
correctly pointing out that:

- The [general-purpose-ecs-roadmap.md](../../roadmap/general-purpose-ecs-roadmap.md)
  Module Catalog explicitly lists genre-specific modules (spatial,
  time, input, render, serialization, lifecycle, physics) as living
  inside `packages/ecs/` — not in the app layer.
- The [prototype-games-roadmap.md](../../roadmap/prototype-games-roadmap.md)
  Rule R1 ("`packages/ecs` must stay byte-identical") means a future
  turn-based prototype in `packages/ecs/examples/` cannot import from
  the roguelike's `src/game/`. Option A would have blocked reuse.

So **Option B** shipped instead: the utility lives in
`packages/ecs/src/modules/turn-based/`, is exported as the
`@pierre/ecs/modules/turn-based` subpath, and is consumed by the roguelike
through the same public import path any future turn-based prototype
would use. The `modules/` wrapper folder groups future opt-in modules
(spatial, time, input, render, …) so the `src/` layout visually
separates **core** from **modules**.

## Location decision — the important part

The tempting location is `packages/ecs/src/turn-cycler.ts`. **Do not put
it there.**

- Turn cycling is a **turn-based-genre concern**, not a core ECS
  primitive. A real-time game (the Snake / Asteroids / platformer
  prototypes on the [prototype-games-roadmap ladder](../roadmap/prototype-games-roadmap.md))
  uses none of it — they have no "whose turn is it" concept.
- The [general-purpose ECS roadmap](../roadmap/general-purpose-ecs-roadmap.md)
  explicitly separates **core** (domain-neutral) from **modules**
  (opt-in, genre-specific). `TurnCycler` is a module, not core.

### Option A — game layer (recommended default)

```
src/game/turn-cycler.ts
src/game/turn-cycler.test.ts
```

- Zero new packaging work.
- Only consumer today is `Game`, so co-locating is fine.
- When a second turn-based project appears, move it to a shared package
  at that point. (YAGNI.)

### Option B — turn-based sub-module inside `@pierre/ecs`

```
packages/ecs/src/turn-based/turn-cycler.ts
packages/ecs/src/turn-based/index.ts   // barrel for turn-based utilities
```

Exported as `@pierre/ecs/modules/turn-based`. Signals "opt-in turn-based
module" through the subpath name. Only makes sense if we anticipate
other turn-based helpers (initiative, phase-order-per-actor, etc.)
landing alongside.

### Option C — standalone package

```
packages/ecs-turn-based/
```

Fully separate package. Overkill until there are multiple consumers
and the surface is non-trivial (probably 3+ utilities).

**Recommendation: Option A.** Move to B only if/when a second
turn-based utility wants a home. Move to C only if the roguelike is not
the only consumer.

## Proposed API

```ts
export interface TurnCyclerTags {
  readonly activeTurn: TagDef;
  readonly controlled: TagDef;   // e.g. PlayerControlledTag
  readonly cameraTarget?: TagDef; // optional — only if the game has a roaming camera
}

export class TurnCycler {
  constructor(world: EcsWorld, tags: TurnCyclerTags);

  /** EntityId currently holding the active-turn tag, or undefined if none. */
  get activeEntityId(): EntityId | undefined;

  /** True if every controlled entity has *cleared* its active-turn tag this round. */
  get allControlledEntitiesActed(): boolean;

  /** Advance to the next controlled entity in insertion order. Rotates camera target if configured. Returns true when the round wrapped (AI turn should run next). */
  advance(): boolean;
}
```

> **Deviation from draft.** The original API included a
> `startNewRound()` helper. It was dropped during implementation (YAGNI)
> — the roguelike never explicitly resets the round; it relies on
> `advance()`'s natural wraparound. `advance()` also returns a `boolean`
> (wrapped / not-wrapped) rather than `void`, matching the inlined
> `Game.advanceTurn` contract it replaces.

All logic reads and writes the injected tag defs. No imports from
`src/components/` or `src/content/`.

## Subtasks

- [x] Land `src/game/turn-cycler.ts` with the class above.
- [x] Land `src/game/turn-cycler.test.ts` covering: empty set,
      single entity no-op, multi-entity round-robin, entity added
      mid-round, ghost active entity, optional cameraTarget (present
      & absent).
- [x] Refactor `Game.advanceTurn` / `allControlledEntitiesActed` /
      `getActiveEntityId` to delegate to a `TurnCycler` instance owned
      by `Game`.
- [x] Verify: full test suite stays green; no observable behaviour
      change.
- [x] Tick B5 in `ecs-engine-audit.md`.

## Risks & tradeoffs

- **Naming.** `TurnCycler` is fine. Avoid `Scheduler` (taken), `TurnManager`
  (too grand), `ActiveCycle` (ambiguous).
- **Camera target coupling.** The camera tag only matters for games
  with a roaming camera. Make it optional on the constructor so a
  future utility doesn't have to fake it.
- **Level transitions.** When the world is replaced mid-session, the
  cycler must be rebuilt against the new world (matches current
  `Game` code).

## Prerequisites

- B1 (generic `EcsWorld`) — done.

## Why this doesn't live in B4's plan

- `TickRunner` runs once per tick and cares about bookkeeping
  (scheduler invocation, flushing). `TurnCycler` runs whenever `Game`
  decides a turn boundary has been crossed (e.g. after player input).
  Different cadences, different callers.
- A real-time prototype has a `TickRunner` and no `TurnCycler` at all.
- A turn-based game like the roguelike has both, but they never call
  each other — `Game` invokes them at different points.

Splitting the plans avoids implying a dependency that isn't there.
