# Rhythm Prototype — Rung 6

Rung 6 in [prototype-games-roadmap.md](../roadmap/prototype-games-roadmap.md):
a 4-lane rhythm game that proves `@pierre/ecs`'s tick abstraction works
when the clock is **owned by someone else** — in this case, the Web
Audio `AudioContext`.

## Assumption under test

Every previous prototype has driven its tick off either
`performance.now()` (via `FixedIntervalTickSource` /
`AnimationFrameTickSource`) or manual calls (card-battler). That silently
assumes the engine can own the clock. Networked lockstep (Rung 9) will
demand the opposite. Rhythm is the cheapest rung to prove this works:
every timing judgement has to be against `audioCtx.currentTime`, not
wall-clock, or audio drift will desync visuals from beats.

## Non-goals

- Audio assets. No sample decoding, no mixed music. A synthesized click
  track on each beat is enough to hear what's happening.
- Chart authoring. Hardcoded 16-note loop at 120 BPM.
- Miss/combo/grade polish. Perfect/Good/OK/Miss counts shown as raw
  integers.
- Mobile / touch input.

## Plan

- [x] Create plan doc (this file).
- [x] Scaffold `packages/ecs/examples/rhythm/` (package.json, tsconfig,
      vite.config, index.html).
- [x] `src/audio.ts` — `AudioContext`, metronome click synth, and a
      custom `AudioClockTickSource` whose `deltaMs` is derived from
      `audioCtx.currentTime` diffs (not `performance.now`).
- [x] `src/game.ts` — `NoteDef` via `simpleComponent`, `makeWorld`,
      `resetGame`, hardcoded 16-note chart, `GameState`.
- [x] `src/systems.ts` — `inputSystem` (drain press queue, judge
      timing), `cullSystem` (miss + destroy past-window notes),
      `spawnSystem` (loop the chart).
- [x] `src/render.ts` — 4 lanes, falling notes, hit line, counters.
- [x] `src/main.ts` — wire world + scheduler + `TickRunner`, keyboard
      with audio-time timestamping, teardown.
- [x] Register in `packages/ecs/examples/hub/` (package.json dep +
      `main.ts` card).
- [x] Update `packages/ecs/examples/README.md` status + roadmap
      `prototype-games-roadmap.md` status.
- [x] `npm run build -w @pierre/ecs-example-rhythm` passes.
- [x] Hub builds with the new card.
- [x] Write `POSTMORTEM.md`.
- [x] Peer review loop until LGTM.

## Engine gaps to watch for

Predictions (to validate in the postmortem):

1. `TickSource` has no slot for "current time as a function". The
   example will have to stash `audioCtx.currentTime` onto `GameState`
   manually. If so, that's a candidate for `TickInfo` getting an
   optional `nowS?: number` — but only if a second consumer (networked
   pong) asks for the same thing.
2. Input edge-clearing via `input.clearEdges()` happens at *tick*
   boundaries, but rhythm needs per-*event* timestamps. The example
   will bypass `createInput`'s edge abstraction and subscribe to
   `KeyboardProvider` directly. That's expected — not an engine gap,
   just a reminder that rhythm is a different input model.
3. `simpleComponent` should carry the `Note` component cleanly without
   custom serialize/deserialize.

## Success criteria

- 4-lane chart loops at 120 BPM.
- Pressing D/F/J/K within ±200 ms of a note's target beat counts as
  a hit; press time judged against `audioCtx.currentTime`.
- Counters: Perfect (±50 ms), Good (±100 ms), OK (±200 ms), Miss.
- Visuals stay glued to audio when the browser tab throttles: notes
  land on the hit line at the same audio-time they do when not
  throttled (no render-time drift).
- < 600 LOC of example code (budget: 500, +100 slack for the custom
  tick source).
- Zero edits to `packages/ecs/src/`.
