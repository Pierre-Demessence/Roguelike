# Pointer support for `@pierre/ecs/modules/input`

First real continuous-input consumer (rung 4 shooter) forced mouse
aim and LMB hold to live as hand-rolled DOM listeners in `main.ts`.
This plan adds a `PointerProvider` to the input module so consumers
can drop the boilerplate and get the same declarative surface the
keyboard provider offers for digital actions.

## Goals

- Expose pointer **position** (in consumer-chosen coordinates) as a
  live-readable `{ x, y }`.
- Expose pointer **buttons** (LMB / RMB / MMB, at minimum) as digital
  actions that plug into the existing `createInput` action map —
  e.g. `fire: [Key.Space, Pointer.LeftButton]`.
- Zero-change backwards compatibility: existing consumers of
  `KeyboardProvider` / `createInput` keep working.
- No ambition to cover scroll/wheel, pointer lock, gestures, or
  touch-multi-touch in v1. Those are separate follow-ups once a
  consumer demands them.

## Non-goals

- Gamepad axes (Path B territory — still wait for a consumer).
- Mouse *delta* (for FPS-style camera look — wait for rung 7 if ever).
- Touch support (Pointer Events API works with touch, but v1 doesn't
  commit to a touch-specific contract).
- Pointer-lock / capture — caller can still call
  `element.requestPointerLock()`; the provider simply tracks
  whatever `PointerEvent` stream the browser produces.

## API sketch (to confirm)

### Pointer buttons as action-map codes

Mirror the `Key` ergonomic object:

```ts
const Pointer = {
  LeftButton:   'Pointer.Left',
  MiddleButton: 'Pointer.Middle',
  RightButton:  'Pointer.Right',
} as const;
```

The provider emits `InputRawEvent` with these codes on
`pointerdown` / `pointerup`. `createInput` treats them identically
to keyboard codes — existing digital action plumbing requires zero
change.

### Position surface

Separate from the action map, since position is *continuous* and
doesn't fit the digital `isDown` / `justPressed` shape:

```ts
interface PointerState {
  /** Current pointer position in consumer coordinates. Read every tick. */
  readonly x: number;
  readonly y: number;
  /** True iff pointer is currently over the target. Useful for UI. */
  readonly over: boolean;
}

class PointerProvider implements InputProvider {
  constructor(options: {
    target: HTMLElement;
    /**
     * Optional projector from PointerEvent to consumer coords. Defaults
     * to client-rect mapping scaled to the element's internal size
     * (canvas.width/height vs getBoundingClientRect width/height).
     */
    project?: (ev: PointerEvent, target: HTMLElement) => { x: number; y: number };
    /**
     * Buttons to report as digital events. Default [0, 1, 2] (LMB, MMB, RMB).
     */
    buttons?: readonly (0 | 1 | 2)[];
  });
  readonly state: PointerState;
  subscribe(handler: (raw: InputRawEvent) => void): () => void;
  dispose(): void;
}
```

Default projector covers the shooter's exact use-case: a CSS-scaled
canvas where consumer wants canvas-internal pixel coordinates. An
identity projector (returning `ev.clientX` / `ev.clientY`) is a
one-liner override.

### Consumer code after migration

```ts
const pointer = new PointerProvider({ target: canvas });
const input = createInput<Action>(
  {
    fire: [Key.Space, Pointer.LeftButton],
    // ... other actions
  },
  [keyboard, pointer],
);

// Each tick:
aim.x = pointer.state.x;
aim.y = pointer.state.y;
if (input.isDown('fire')) spawnBullet(...);
```

Compared to today's shooter code, this removes: four event
listeners + two DOM listener tear-downs + the `fireHeld` boolean on
`GameState` + the `state.aim` wiring in `main.ts`.

## Design questions to confirm before implementation

**Q1. Pointer codes on `Key` or a sibling `Pointer` object?**

Option A — sibling constant (as sketched above). Keeps keyboard codes
as `Key.*` and pointer codes as `Pointer.*`. Pro: reads naturally
(`[Key.Space, Pointer.LeftButton]`). Con: two namespaces to import.

Option B — fold into `Key` (`Key.MouseLeft`, etc). Pro: single
import. Con: misleading — they're not keyboard codes. Con: future
providers (touch, gamepad) have nowhere to go.

Option C — no exported constant, use raw strings (`'Pointer.Left'`).
Pro: zero ergonomics tax. Con: typo-prone, same reason `Key` exists.

Recommended: **A**. Mirrors `Key` exactly, leaves room for
`Gamepad.ButtonA` / etc later.

**Q2. Does `PointerState` live on the provider or integrate into `InputState`?**

Option A — lives on the provider (`pointer.state.x`). Caller reads
directly. Pro: simple, no extension of the generic `InputState<T>`
type. Con: two surfaces to remember (`input.isDown` vs
`pointer.state.x`).

Option B — `createInput` exposes a unified surface like
`input.pointer.x`. Pro: one import. Con: couples `createInput` to a
specific non-digital notion of "pointer" — awkward generalisation
and forces `InputState<T>` to grow a wart.

Recommended: **A**. `InputState<T>` stays cleanly digital; analog
values live on whatever provider owns them. If a future `AxisState`
interface emerges, it's the same shape.

**Q3. Default projector — canvas-internal coords, or identity?**

Option A — canvas-aware default: inspect `target.width`/`height`
(if canvas) vs `getBoundingClientRect()` to produce coordinates in
the target's own coordinate system. Great for 100% of game
consumers (all four prototypes would want this).

Option B — identity default (raw `clientX`/`clientY`). Simpler
library code, pushes projection to every consumer.

Recommended: **A** *with* a narrow branch: if `target` is an
`HTMLCanvasElement`, scale by `width/rect.width`; else identity. The
shooter migration becomes trivial and non-canvas consumers (the
card battler's DOM approach in rung 5) aren't punished.

**Q4. Edge semantics on pointer buttons — identical to keyboard?**

The input module's edges are action-level, not code-level.
`justPressed('fire')` already fires on the first aliased key *or
button* going down. No special handling needed — buttons piggyback
on the existing pipeline. Nothing to decide.

## Implementation subtasks

- [x] Agree on Q1/Q2/Q3 answers (ask in final question).
- [x] New file `packages/ecs/src/modules/input/pointer-provider.ts`:
  `Pointer` constant, `PointerState`, `PointerProvider`.
- [x] Export from `packages/ecs/src/modules/input/index.ts`.
- [x] Unit tests in `packages/ecs/src/modules/input/pointer-provider.test.ts`
  covering: position tracking, CSS scaling, button down/up emits
  correct raw events, `over` flag flips on pointerenter/pointerleave,
  dispose tears down listeners, integration with `createInput` for a
  mixed keyboard+pointer action map.
- [x] Update `packages/ecs/src/modules/input/README.md` with the
  pointer section and a worked example.
- [x] Migrate the shooter prototype to use `PointerProvider`.
  Remove the bespoke DOM listeners from `main.ts` and the
  `fireHeld` field from `GameState`. Update POSTMORTEM.md to
  reflect the fix: move the "pointer gap" finding into a
  "resolved after rung 4" section.
- [x] Re-run `npm --workspace @pierre/ecs run test`,
  `npm --workspace @pierre/ecs-example-top-down-shooter run build`,
  and top-level `npm run build`.
- [x] Peer-review loop via subagent.
- [x] Move plan to `docs/plans/done/` in the same commit as the
  feature landing.

## Validation

- Shooter prototype plays identically after migration.
- Shooter LOC goes **down** (the migration is a net deletion — that's
  the point).
- Pointer module tests pass.
- Top-level build passes.
- Engine public API surface grows by one provider + one exported
  constant + one type, and nothing else.
