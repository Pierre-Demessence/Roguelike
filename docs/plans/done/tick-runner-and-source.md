---
title: TickRunner + TickSource
created: 2026-04-17
completed: 2026-04-20
status: done
priority: medium
tags: [ecs, architecture, tick, scheduler, engine-purity]
---

# TickRunner + TickSource (audit B4 + GP roadmap M2)

## Outcome vs draft

Shipped in three commits:

1. **`fdfea85`** — split tick infrastructure: core owns `TickInfo` +
   `TickSource` interfaces and `TickRunner`; `modules/tick/` owns
   concrete impls (today: `ManualTickSource`). Layering rule:
   **Core = interfaces + universal machinery; Modules = concrete
   implementations.**
2. **`d3e190e`** — add `onBeforeFlush` hook to `TickRunner`. Emits
   tick-boundary events (e.g. `TurnCompleted`) inside the post-tick
   `finally`, BEFORE the flush, so they drain with the systems' events.
   Not in the original draft — emerged from implementation as the right
   shape for consumers that need both `onTickComplete` (post-flush:
   read ctx, queue transitions) and a pre-flush emission point.
3. **(this commit)** — migrate `Game.runSystems()` to drive a
   `ManualTickSource` + `TickRunner`. Mid-tick world-swap replaced by
   a queued `pendingTransition` closure applied in `onTickComplete`
   (tick is atomic; the descend-tick renders the old level one last
   time, the transition swaps worlds between ticks).

Draft open questions — resolved:

- "Should `TickRunner` also own the context factory?" — **yes**, via
  `contextFactory(info)`.
- "Multiple listeners on `TickSource.subscribe`?" — **yes**, mirror of
  `EventBus` / `ComponentStore.subscribe`.
- "What if `scheduler.run` throws?" — **flush-in-finally, rethrow**.
  `onBeforeFlush` also fires in the finally (verified by test).

Combined plan because the two items are the same refactor viewed from
two sides: **B4** is "extract per-tick bookkeeping out of `Game`", **M2**
is "make *when* a tick fires pluggable". Doing one without the other
either leaves `turnNumber` baked into the core runner (the trap B4 was
supposed to fix) or leaves the runner inventing its own ad-hoc
scheduling interface.

## Status

**Draft, not scheduled.** First prototype on the
[prototype-games-roadmap](../roadmap/prototype-games-roadmap.md) ladder
(Snake) is the concrete driver. Do not land speculatively — land when
either (a) the first prototype is actually being built, or (b) the
current turn loop grows a feature that genuinely needs the indirection
(e.g. a real-time combat mode, animation-frame interpolation, or replay).

## Why combined

- A `TickRunner` without a `TickSource` is a closed pipe — it has to
  invent its own "when do I fire" signal, and the only sensible default
  is the current turn-based model, which reintroduces the very
  assumption B4 was extracting.
- A `TickSource` without a `TickRunner` is useless — it fires a signal
  that nothing consumes. You'd end up with callers hand-rolling the
  `scheduler.run(ctx); events.flush(); lifecycle.flush(); ...` sequence,
  which is what we had in `Game.runSystems()` pre-B4.
- Designing them together lets the runner's shape be driven by what
  `TickSource` actually emits (`TickInfo`), instead of by what the current
  turn loop happens to pass around.

## Goals

1. Remove per-tick bookkeeping from `Game.runSystems()`.
2. Make "when does a tick fire" a pluggable concern, not a core
   assumption.
3. Keep the *current* turn-based behaviour 1-for-1 identical — no
   observable behaviour change in the roguelike.
4. Make it possible for an external app (first candidate: Snake) to
   swap in a different `TickSource` without touching `packages/ecs/src/`.

## Non-goals

- Implementing fixed-timestep physics, variable-timestep rendering, or
  hybrid models. Ship `ManualTickSource` only; the interface must
  accommodate the others but the implementations wait for a real driver.
- Moving the tick counter into ECS-as-resource. `turnNumber` stays
  outside ECS (see
  [ecs-purity-audit.md Category B](ecs-purity-audit.md)).
- Scheduler changes. This plan only touches how the scheduler is
  *invoked*, not how systems are registered or ordered.

## Proposed API

### `TickInfo`

```ts
export interface TickInfo {
  /** Monotonic, source-specific tick index. */
  readonly tickNumber: number;
  /** Absent for discrete (turn) sources. Wall-clock ms since previous tick. */
  readonly deltaMs?: number;
  /** What kind of source fired this tick — lets consumers branch. */
  readonly kind: 'discrete' | 'fixed' | 'variable';
}
```

### `TickSource`

```ts
export interface TickSource {
  /** Register a listener. Returns an unsubscribe function. */
  subscribe(handler: (info: TickInfo) => void): () => void;
  /** Start emitting. Idempotent. */
  start(): void;
  /** Stop emitting. Idempotent. Pending in-flight ticks may still fire. */
  stop(): void;
}
```

### `ManualTickSource`

The only implementation shipped in this plan. Matches current
roguelike behaviour.

```ts
export class ManualTickSource implements TickSource {
  tick(): void;                 // call to emit a discrete tick
  get tickNumber(): number;     // last-emitted value
  subscribe(...): () => void;
  start(): void;                // no-op (no internal timer)
  stop(): void;                 // no-op
}
```

### `TickRunner<TCtx>`

```ts
export class TickRunner<TCtx extends { events: EventBus<unknown> }> {
  constructor(opts: {
    scheduler: Scheduler<TCtx>;
    source: TickSource;
    /** Rebuild the per-tick context. Called once per tick. */
    contextFactory: (info: TickInfo) => TCtx;
    /** Optional: access to the current world for post-tick flushing. */
    world: EcsWorld;
  });
  start(): void;                // subscribes to source + calls source.start()
  stop(): void;                 // unsubscribes + calls source.stop()
}
```

Per-tick sequence (after subscribing):

1. `ctx = contextFactory(info)`
2. `scheduler.run(ctx)`
3. `ctx.events.flush()`
4. `world.lifecycle.flush()`
5. `world.flushDestroys()`
6. `world.clearAllDirty()`

## Migration path for the roguelike

`Game` keeps `turnNumber` (it's still a game-level concept — displayed
in UI, persisted to saves). Internally:

- `Game` owns a `ManualTickSource` and a `TickRunner` wired to it.
- `Game.runSystems()` becomes `this.tickSource.tick()`. `turnNumber` is
  incremented from a `source.subscribe(...)` hook inside `Game`, OR
  read off `source.tickNumber` when persisting.
- The old `events.flush() / clearAllDirty() / flushDestroys()` dance
  inside `runSystems()` is deleted — the runner owns it now.
- `TurnCompleted` still fires from `Game` (it's a game event, not a
  tick event) — `Game` subscribes to the source and emits it.

## Subtasks

- [x] Land the `TickInfo` / `TickSource` interface in
      `packages/ecs/src/tick-source.ts`, exported from the barrel and as
      a `./tick-source` subpath.
- [x] Land `ManualTickSource` as a concrete impl under
      `packages/ecs/src/modules/tick/manual-tick-source.ts` (core owns
      the interface; modules own implementations), with unit tests:
      multi-subscriber, unsubscribe, start/stop idempotence, tick
      ordering.
- [x] Land `TickRunner<TCtx>` in `packages/ecs/src/tick-runner.ts`,
      exported from the barrel and as a `./tick-runner` subpath.
      Tests: one-subscriber-per-source, per-tick ordering (scheduler
      before flushes, lifecycle before destroys), stop() during a tick.
      Engine-internal test uses an inline `StubSource` to keep core
      tests independent of the module.
- [x] Migrate `Game.runSystems()` to drive a `ManualTickSource`.
      Verify: full test suite stays green; no observable roguelike
      behaviour change. Mid-tick world-swap replaced by queued
      `pendingTransition` applied between ticks (tick is atomic).
      `TurnCompleted` emitted from a tail system (`turn-complete-emitter`)
      ordered after render, so it drains on the runner's flush.
- [x] Update `packages/ecs/docs/` — tick interfaces + runner listed under
      Primitives; `modules/tick/` section documents concrete impls only.
- [x] Tick B4 in `ecs-engine-audit.md`; note M2 progress in
      `general-purpose-ecs-roadmap.md` Step 4.

## Risks & tradeoffs

- **Indirection cost.** `Game.runSystems()` → `tickSource.tick()` adds
  one level of indirection. Acceptable.
- **Context factory closure.** The factory must capture a reference to
  the current world (which can change on level transition). Mirrors the
  existing context-rebuild-on-world-swap logic; already proven in B3.
- **Over-abstracting too early.** Shipping `FixedTickSource` etc. now
  would be speculative. Ship the interface + `ManualTickSource` only.

## Prerequisites

All done:

- B1 (generic `EcsWorld`).
- A2 (deferred destroy — `flushDestroys`).
- B3 (event-bus ownership on `Game`, not `World`).
- A3 (`world.lifecycle` flush).

## Open questions

- Should `TickRunner` also own the context factory, or should `Game`
  call `scheduler.run(ctx)` inside its own source handler?
  Leaning "runner owns it" — the whole point is to consolidate
  bookkeeping, and the factory is part of that.
- Does `TickSource.subscribe` support multiple listeners?
  Proposal: yes (mirror `EventBus` / `ComponentStore.subscribe`), so
  `Game` can attach `turnNumber++` independently from the runner.
- What happens if `scheduler.run` throws?
  Proposal: flush lifecycle + destroys anyway (in `finally`), rethrow.
  Matches the current implicit behaviour.
