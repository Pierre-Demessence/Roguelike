---
title: Turn Cycler Utility
created: 2026-04-17
status: draft
priority: low
tags: [ecs, architecture, turn-based, module-layering]
---

# Turn Cycler (audit B5)

Extract `Game.advanceTurn` / `allControlledEntitiesActed` /
`getActiveEntityId` into a reusable utility parameterized by three tag
defs. Independent of B4 / M2 — no shared code path.

## Status

**Draft, not scheduled.** Low urgency: the current inlined logic works,
is well-tested, and isn't blocking anything. Land only when a second
turn-based consumer actually needs it, or when a clean extraction makes
`Game.ts` materially smaller.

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

Exported as `@pierre/ecs/turn-based`. Signals "opt-in turn-based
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

  /** Advance to the next controlled entity in insertion order. Rotates camera target if configured. */
  advance(): void;

  /** Reset at end-of-round: re-tag every controlled entity as having a fresh turn. */
  startNewRound(): void;
}
```

All logic reads and writes the injected tag defs. No imports from
`src/components/` or `src/content/`.

## Subtasks

- [ ] Land `src/game/turn-cycler.ts` with the class above.
- [ ] Land `src/game/turn-cycler.test.ts` covering: single controlled
      entity, multiple entities round-robin, entity removed mid-round,
      `startNewRound` re-seeds correctly, optional cameraTarget.
- [ ] Refactor `Game.advanceTurn` / `allControlledEntitiesActed` /
      `getActiveEntityId` to delegate to a `TurnCycler` instance owned
      by `Game`.
- [ ] Verify: full test suite stays green; no observable behaviour
      change.
- [ ] Tick B5 in `ecs-engine-audit.md`.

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
