# Rung 5 — Card battler prototype

Fifth rung of the prototype-games roadmap. Slay-the-Spire-lite:
turn-based card combat with DOM rendering, drag-to-play, one
enemy. Proves `@pierre/ecs`'s `Renderer<TCtx>` interface isn't
secretly coupled to pixel buffers, and proves the tick model
handles "wait for player forever" cleanly via the existing
`ManualTickSource`.

## Goals

1. **Prove `Renderer<TCtx>` is genuinely pluggable.** Ship a DOM
   renderer class that implements the same `Renderer<TCtx>`
   contract as `Canvas2DRenderer` but writes to `HTMLElement`s,
   not a canvas context.
2. **Prove turn-based / event-driven tick works.** Drive the
   scheduler via `ManualTickSource` — no `setInterval`, no rAF for
   logic. Logic ticks fire only when the player commits an action
   (play card, end turn) or when the enemy's turn resolves.
3. **Exercise `PointerProvider` at drag-and-drop fidelity.** No
   new input module work expected; the rung-4 provider is
   sufficient.
4. **Pattern: card-as-entity with function-ref effects.** Each
   card is an `EntityId` with a `Card` component + zone tag
   (`InHandTag` / `InDeckTag` / `InDiscardTag`). Zone transitions
   are tag swaps. Effects are plain function refs on card defs.

## Non-goals

- No card-battler-specific engine module (per R1: engine stays
  untouched unless a gap forces it).
- No reusable DOM renderer module. The renderer lives in
  `examples/card-battler/src/render.ts` and is prototype-local.
  If a second DOM-heavy consumer materialises later, extract
  then.
- No animation (cards teleport between zones, no tweens). This
  is the prototype's biggest cut — skip it ruthlessly to stay
  under LOC.
- No card collection, deckbuilding, rewards, or multi-encounter
  progression. One fight, reload to try again.
- No status effects beyond `Block` (damage absorber that resets
  on player turn start).
- No relics / artifacts.
- No serialization (M5) beyond what "refresh browser = reset" already
  implies. Stretch goal only.

## Requirements (EARS)

- **THE SYSTEM SHALL** render the hand, deck pile, discard pile,
  enemy, player health, and energy as DOM elements updated each
  tick.
- **WHEN** the player presses LMB on a card element, **THE SYSTEM
  SHALL** enter drag state, track the pointer, and follow the
  card element's screen position to the pointer.
- **WHEN** the player releases LMB while dragging a card over the
  enemy zone and the card's energy cost ≤ current energy, **THE
  SYSTEM SHALL** resolve the card's effect, move the card to the
  discard pile, deduct energy, and tick once.
- **WHEN** the player releases LMB anywhere else while dragging,
  **THE SYSTEM SHALL** return the card to the hand with no tick.
- **WHEN** the player clicks End Turn, **THE SYSTEM SHALL** reset
  block, discard the hand, run enemy intent, reset energy, draw
  5, and tick.
- **WHEN** enemy HP reaches 0, **THE SYSTEM SHALL** set phase to
  `victory` and stop accepting input other than Reset.
- **WHEN** player HP reaches 0, **THE SYSTEM SHALL** set phase to
  `defeat` and stop accepting input other than Reset.
- **IF** the deck is empty when drawing, **THEN THE SYSTEM
  SHALL** shuffle the discard pile back into the deck before
  continuing the draw.
- **IF** the deck AND the discard are both empty when drawing,
  **THEN THE SYSTEM SHALL** stop drawing (hand may have fewer
  than 5 cards) and log a debug warning.
- **WHEN** a card's effect resolves, **IF** the enemy is already
  dead (phase == `victory`), **THEN THE SYSTEM SHALL** skip the
  effect and discard the card.

## Design

### Folder layout (matches siblings)

```
packages/ecs/examples/card-battler/
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── src/
    ├── components/
    │   ├── card.ts            // Card, Block, Health, EnemyIntent defs + tags
    │   └── index.ts           // barrel
    ├── systems/
    │   ├── drag.ts            // reads pointer, updates dragged card transform, resolves drops
    │   ├── turn.ts            // phase transitions, enemy-intent resolve
    │   └── index.ts           // barrel
    ├── cards.ts               // Strike, Defend, Heavy defs + starting deck factory
    ├── game.ts                // GameState, makeWorld, resetGame
    ├── main.ts                // bootstrap, input/pointer wiring, scheduler
    └── render.ts              // DomRenderer class (Renderer<DomRenderContext>)
```

### GameState

```ts
interface GameState {
  dtMs: number;                    // always 0 for ManualTickSource ticks
  elapsedMs: number;               // total ticks count × nothing; rough monotonic counter
  events: EventBus<CardEvent>;
  world: EcsWorld;
  input: InputState<Action>;
  pointer: PointerState;
  phase: 'player' | 'enemy' | 'victory' | 'defeat';
  playerId: EntityId;
  enemyId: EntityId;
  energy: number;
  energyMax: number;
  drag: null | { cardId: EntityId; offsetX: number; offsetY: number };
  endTurnPending: boolean;         // set by End-Turn button click, drained by turn system
}
```

### Components

```ts
interface Card {
  def: CardDef;       // name, cost, effect function, description
}
interface Health {
  current: number; max: number;
}
interface Block {
  amount: number;
}
interface EnemyIntent {
  kind: 'attack' | 'block';
  value: number;
}
// Tags (discriminators)
const InHandTag   = Symbol('InHand');
const InDeckTag   = Symbol('InDeck');
const InDiscardTag = Symbol('InDiscard');
const PlayerTag   = Symbol('Player');
const EnemyTag    = Symbol('Enemy');
const EnergyZoneTag = Symbol('EnergyZone'); // for DOM render identity
```

### Card defs

```ts
interface CardDef {
  readonly id: string;
  readonly name: string;
  readonly cost: number;
  readonly description: string;
  readonly effect: (ctx: GameState) => void;
}

const Strike: CardDef = {
  id: 'strike', name: 'Strike', cost: 1,
  description: 'Deal 6 damage.',
  effect: ctx => dealDamage(ctx, ctx.enemyId, 6),
};
const Defend: CardDef = {
  id: 'defend', name: 'Defend', cost: 1,
  description: 'Gain 5 Block.',
  effect: ctx => addBlock(ctx, ctx.playerId, 5),
};
const Heavy: CardDef = {
  id: 'heavy', name: 'Heavy Strike', cost: 2,
  description: 'Deal 9 damage.',
  effect: ctx => dealDamage(ctx, ctx.enemyId, 9),
};

// Starting deck: 5 Strike, 4 Defend, 1 Heavy = 10 cards
```

### DOM renderer (prototype-local)

Implements `Renderer<DomRenderContext>`. Render context:

```ts
interface DomRenderContext {
  root: HTMLElement;
  world: EcsWorld;
  state: GameState;
}
```

Strategy (simplest that proves pluggability):

- Renderer owns a `Map<EntityId, HTMLElement>` keyed by card /
  actor entity.
- `render(ctx)`:
  1. Ensure DOM nodes exist for every card entity + player + enemy.
     Create missing, remove orphans (entities no longer present
     in world).
  2. For each card entity, read its zone tag and update:
     - Parent element (hand row / deck pile / discard pile / drag layer)
     - `transform: translate(x,y)` for drag state
     - Text content (name, cost, description)
     - Class list (`playable` if cost ≤ energy, `dragging` if being dragged)
  3. For player + enemy, update HP bar width and text.
  4. Update HUD (energy, phase label, End Turn button enabled state).

No virtual DOM. No keyed diffing beyond the entity-id map. Zone
parent changes are cheap `parentEl.appendChild(cardEl)` which
moves the node; browser handles layout.

### Event-driven tick

```ts
const tickSource = new ManualTickSource();
const runner = new TickRunner({ scheduler, ctx: state, source: tickSource });
runner.start();

// Input handlers call tickSource.tick() after mutating state:
endTurnButton.addEventListener('click', () => {
  state.endTurnPending = true;
  tickSource.tick();
});
// Drag system also calls tickSource.tick() on successful card play
// (inside the scheduler run, via a ctx-level flag consumed next tick —
// or more simply, via a follow-up scheduled tick from the input handler).
```

Render loop is independent: `AnimationFrameTickSource` drives
`render()` at rAF rate so drag visuals feel smooth even between
logic ticks.

### Drag system

```ts
function dragSystem(ctx: GameState): void {
  // 1. If no drag and LMB pressed over a card element, find the card
  //    entity by looking up the card DOM node under (pointer.x, pointer.y)
  //    — use the renderer's entity-id map.
  //    Start drag if cost ≤ energy.
  // 2. If dragging, update visual position (render handles it from drag state).
  // 3. If LMB released while dragging:
  //    a) over enemy element → resolve effect, move to discard, tick
  //    b) elsewhere → clear drag, no tick
}
```

The drag system is the only system that needs to do DOM
hit-testing. It can use `document.elementFromPoint(x, y)` +
`dataset.entityId` (renderer writes this on each node). Keeps the
system decoupled from the renderer's internal map.

**Contract the renderer upholds for hit-testing**: every card,
player, enemy, and drop-zone root element carries a
`data-entity-id="<id>"` attribute, and all inner nodes either
inherit via the `closest('[data-entity-id]')` walk or are marked
`pointer-events: none`. The drag system does `elementFromPoint`
then `closest('[data-entity-id]')` to resolve the entity.

### Entity lifecycle (cards live forever)

Card entities are created once during game init (one entity per
instance, so 5 Strike entities + 4 Defend + 1 Heavy = 10 card
entities). They are **never destroyed** during a match — zone
tags swap as they move between deck, hand, and discard. On Reset,
the whole world is thrown away and recreated.

Consequence: the DomRenderer's "remove orphans" logic really only
applies to the player and enemy entities (enemy can die mid-run).
For cards, the renderer tracks the DOM node once and reparents it
on zone changes rather than creating/destroying.

### DOM structure and CSS constraints

Root layout is static (written once by the renderer on first
render):

```html
<div class="cb-root">
  <div class="cb-enemy-zone" data-entity-id="...">...</div>
  <div class="cb-player-hud" data-entity-id="...">...</div>
  <div class="cb-discard-zone"></div>
  <div class="cb-deck-zone"></div>
  <div class="cb-hand-zone"></div>
  <button class="cb-end-turn">End Turn</button>
  <div class="cb-drag-layer"></div>
</div>
```

- `.cb-hand-zone` — flex row with gap.
- `.cb-drag-layer` — `position: fixed; inset: 0; pointer-events:
  none; z-index: 1000`. Dragged cards are reparented here and
  positioned via `transform: translate(x, y)`. Children don't
  capture events (the drag system reads PointerProvider
  directly), and the layer itself doesn't intercept pointer
  events so drop-targets underneath still receive hover.
- Cards carry class `playable` when cost ≤ energy and
  `dragging` when in drag layer.

### CardEvent union

```ts
type CardEvent =
  | { type: 'CardPlayed'; cardId: EntityId }
  | { type: 'PlayerDamaged'; amount: number }
  | { type: 'EnemyDamaged'; amount: number }
  | { type: 'TurnEnded' };
```

Events drive nothing critical this rung — they're logged for
debug + will be the hook point if animations or sound are added
later.

### Card-play resolution (defensive, batched)

The turn system resolves card plays one at a time. `dealDamage`
and `addBlock` helpers early-return if the target entity has no
`Health`/`Block` component, so a card resolved after the enemy
died is a safe no-op. Draw-5-at-turn-start is a single-step
batch: draw, draw, draw, draw, draw; each draw checks empty-deck
and triggers reshuffle if needed.

### Input priority: drag vs. End Turn

Both the End Turn button's `click` handler and the drag system's
release resolution can call `tickSource.tick()`. Ordering:

- The drag system reads pointer state inside the scheduler run.
  If a drop resolves, it calls `tick()` inline (re-entrant is
  fine because `ManualTickSource.tick()` is synchronous and the
  scheduler finishes the current pass first).
- End Turn's `click` handler only sets `endTurnPending = true`
  and calls `tickSource.tick()`. The turn system consumes the
  flag in the next tick. If End Turn is clicked mid-drag, the
  drag is already committed or cancelled by the time the
  endTurnPending tick runs.
- Edge case: End Turn clicked while `state.drag !== null`. The
  turn system sees drag is active and short-circuits (does not
  end the turn) until drag state is clear.

## Design questions (resolved up-front)

1. **DOM renderer scope** — prototype-local (option B).
   [resolved]
2. **Card data shape** — card-as-entity + function-ref effects.
   [resolved]
3. **Content scope** — 3 cards (Strike/Defend/Heavy), 1 enemy.
   [resolved]
4. **Hit-testing** — `document.elementFromPoint` + `data-entity-id`
   on DOM nodes. [resolved in this plan]
5. **Render loop separation** — keep `AnimationFrameTickSource`
   for rendering so drag is smooth; `ManualTickSource` only
   drives logic. [resolved in this plan]
6. **Entity lifecycle** — card entities live for the whole
   match; zone tag swaps move them between deck/hand/discard;
   only Reset destroys. [resolved in this plan]
7. **Hit-test contract** — renderer puts `data-entity-id` on
   every interactive root; drag system uses `elementFromPoint`
   - `closest('[data-entity-id]')`. [resolved in this plan]
8. **Empty-deck-AND-discard** — stop drawing, log warning; not
   reachable in designed content but guarded. [resolved]
9. **End-Turn mid-drag** — turn system short-circuits if
   `state.drag !== null`. [resolved]

## Implementation subtasks

Staged into phases so the prototype lands incrementally.

### Phase A — scaffold

- [ ] Create `packages/ecs/examples/card-battler/` with
  `package.json`, `tsconfig.json`, `vite.config.ts`,
  `index.html`, empty `src/main.ts` that renders a stub.
- [ ] Add to root workspace if needed and to the examples hub
  registry (check how asteroids/shooter are registered in
  `packages/ecs/examples/hub/`).
- [ ] Verify `npm --workspace @pierre/ecs-example-card-battler run build`
  and `run dev` both work.

### Phase B — renderer + world

- [ ] `src/game.ts`: `GameState` interface, `makeWorld()`, card
  entity factory.
- [ ] `src/components/card.ts`: `Card`, `Health`, `Block`,
  `EnemyIntent` defs; zone tags.
- [ ] `src/cards.ts`: `Strike`, `Defend`, `Heavy` defs,
  `buildStartingDeck()`.
- [ ] `src/render.ts`: `DomRenderer` class implementing
  `Renderer<DomRenderContext>`. Create zones, render static
  player/enemy cards at fixed positions, render hand.
- [ ] Static scene visible in browser: player + enemy + 5
  face-up card divs. No interaction yet.

### Phase C — turn + play

- [ ] `src/systems/turn.ts`: handle `endTurnPending`, discard
  hand, run enemy intent (attack or block), reset block + energy,
  draw 5, flip to player phase. Also handle phase transitions
  on HP ≤ 0.
- [ ] End-Turn button wired to set `endTurnPending` + call
  `tickSource.tick()`.
- [ ] Shuffle-discard-back-into-deck on empty-deck draw.

### Phase D — drag-and-drop

- [ ] `src/systems/drag.ts` per design above.
- [ ] `document.elementFromPoint` + `data-entity-id`
  hit-testing.
- [ ] Visual: dragging card follows pointer; dimmed if
  unaffordable.
- [ ] Drop-on-enemy → resolve → discard → tick.
- [ ] Drop-elsewhere → snap back.

### Phase E — polish

- [ ] HP bars, energy counter, phase label, simple CSS.
- [ ] Reset button to restart on victory/defeat.
- [ ] Tooltip on hover showing card description (native `title`
  attr is enough).

### Phase F — handoff

- [ ] `POSTMORTEM.md` covering what worked, what was awkward,
  engine gaps surfaced (expect: something to do with entity
  lifecycle → DOM diffing, maybe keyboard shortcuts to end turn).
- [ ] Re-run `npm test` and `npm run build`.
- [ ] Peer-review loop via subagent.
- [ ] Move plan to `docs/plans/done/` in the final commit.

## Validation

- Playable round: start → draw 5 → play 1–3 cards → end turn →
  enemy hits → repeat → eventually win or lose. No console
  errors.
- `Renderer<DomRenderContext>` implements the same
  `Renderer<TCtx>` interface `Canvas2DRenderer` does. `grep` for
  the interface import should show two implementors.
- `ManualTickSource` used (and working) as the logic-tick
  source.
- Target LOC ~600. Stretch cut at 750.
- All existing tests still pass. No engine edits expected; if
  any are needed, they get their own plan + commit.

## Expected engine gaps to surface

Per roadmap: "Generic `Renderer` interface with DOM as a backend.
Entity lifecycle events (A3) driving DOM diffing."

- The `Renderer` interface already exists and is being proven in
  this rung — not a gap, a validation.
- **A3 (entity lifecycle events)** — not yet shipped. The DOM
  renderer will poll `world.getTag(…)` each render rather than
  react to lifecycle events. If that proves painful, it's a real
  finding for the POSTMORTEM; if it doesn't, A3 stays deferred.
- Anything else is a bonus finding to document in the POSTMORTEM.

## Out-of-session notes

This is session A: plan only. Implementation split across
subsequent sessions along the Phase A–F boundaries. Each phase
lands as its own commit; the plan moves to `done/` in the final
commit.
