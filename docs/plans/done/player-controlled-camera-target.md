---
title: "Split PlayerControlled & CameraTarget Components"
created: 2025-04-13
status: done
priority: low
tags: [ecs, architecture, camera, input, refactor, summons, party]
depends-on: docs/plans/ecs-purity-audit.md (Category A)
---

# Split `PlayerControlled` & `CameraTarget` Components

Decouple the three roles currently conflated by a single `playerId` field:
**input target**, **camera target**, and **game-logic anchor**.
Support multiple player-controlled entities (summons, party members)
without touching UI, FOV, or inventory systems.

## Problem Statement

`Game.playerId` is a single `EntityId` threaded through `TurnContext`
to every system. It simultaneously means:

1. "Which entity receives keyboard actions" (player-action system)
2. "Which entity the viewport centers on" (render system, base-renderer)
3. "Which entity is 'the player' for FOV, AI targeting, death checks"

This coupling blocks gameplay features that require separating these roles.

## Motivation

### Immediate value (low-cost)

- **Summons**: Player casts a summon spell → the summoned creature gets
  `PlayerControlledTag`. Player cycles to it, gives move/attack commands,
  cycles back. No inventory/equipment UI needed for summons.
- **Companions / pets**: Same pattern — controlled entities without
  inventory management.

### Future value (higher complexity, out of scope)

These are **not** part of this plan but the tag architecture enables them:

- Possession / mind-control mechanics
- Full party-based RPG control (requires per-character UI: inventory,
  equipment, stats panels, per-player FOV)
- Cinematic camera sequences / cutscenes
- Hotseat multiplayer (requires per-player FOV, turn indicator UI)

## Design

### New Tags

Three new tags in `src/components/tags.ts`:

| Tag | Store name | Purpose |
|-----|-----------|---------|
| `PlayerControlledTag` | `playerControlled` | Entity that can receive player input (may be multiple) |
| `ActiveTurnTag` | `activeTurn` | Entity currently receiving input RIGHT NOW (exactly one) |
| `CameraTargetTag` | `cameraTarget` | Entity the renderer centers the viewport on |

The existing `PlayerTag` remains — it identifies "this is THE player
character" for AI exclusion, save/load, death = game over, FOV origin,
and UI panels (inventory, equipment, stats).

### Tag Responsibilities

| Concern | Which tag | Single or multi? |
|---------|----------|-----------------|
| Receives keyboard input this tick | `ActiveTurnTag` | Exactly one |
| Can receive input (on their turn) | `PlayerControlledTag` | One or more |
| Camera follows | `CameraTargetTag` | Exactly one |
| Game identity (FOV, AI target, death, UI) | `PlayerTag` | Exactly one |

### Normal Play (No Summons)

All four tags on the hero. Behavior identical to current `ctx.playerId`.

### With Summons

| Entity | `PlayerTag` | `PlayerControlledTag` | `ActiveTurnTag` | `CameraTargetTag` |
|--------|:-----------:|:--------------------:|:---------------:|:-----------------:|
| Hero (hero's turn) | Yes | Yes | **Yes** | **Yes** |
| Summon (hero's turn) | — | Yes | — | — |
| Hero (summon's turn) | Yes | Yes | — | — |
| Summon (summon's turn) | — | Yes | **Yes** | **Yes** |

### Turn Cycle

1. Hero has `ActiveTurnTag` + `CameraTargetTag` → wait for input
2. Hero acts → resolve action
3. Move `ActiveTurnTag` + `CameraTargetTag` to next `PlayerControlled` entity
4. If more controlled entities remain → wait for input (step 1 for summon)
5. All controlled entities have acted → run AI turn → render → new round

### Scoped Simplifications

These simplifications keep the change small and avoid UI/FOV rework:

- **FOV**: Always computed from `PlayerTag` entity position. Summons
  use the hero's visibility — you can't see through a summon's eyes.
- **UI panels**: Inventory, equipment, and stats HUD always show
  the `PlayerTag` entity's data. No multi-character UI.
- **Camera**: Follows `CameraTargetTag` entity — pans to summon on
  their turn, back to hero after.
- **Death**: If a summon dies, remove its `PlayerControlledTag`.
  If the `PlayerTag` entity dies → game over (unchanged).
- **AI targeting**: AI targets `PlayerTag` entity for chase/attack,
  but also attacks `PlayerControlledTag` entities if adjacent
  (treat controlled entities as hostile to AI).

### `TurnContext` Changes

Keep `playerId` field but derive it from `PlayerTag` query.
Add a new field `activeEntityId` derived from `ActiveTurnTag`:

```ts
export interface TurnContext {
  // ... existing fields ...
  playerId: EntityId;        // PlayerTag entity (hero) — for FOV, AI, death, UI
  activeEntityId: EntityId;  // ActiveTurnTag entity — receives input this tick
}
```

Systems choose which field to use based on their concern:

- `player-action.ts` → `ctx.activeEntityId` (input goes here)
- `fov.ts` → `ctx.playerId` (FOV origin is always the hero)
- `ai.ts` → `ctx.playerId` (AI targets the hero)
- `render.ts` → queries `CameraTargetTag` directly

### `Game` Class Changes

`Game.playerId` remains as a private field for **serialization only**
(save files store a concrete `EntityId`). On load, it's validated against
`world.players` as it already is today.

`Game.buildContext()` derives both `playerId` and `activeEntityId`
from tag queries.

New method `Game.advanceTurn()` cycles `ActiveTurnTag` + `CameraTargetTag`
through `PlayerControlled` entities, then triggers AI once all have acted.

## Current `playerId` Usage Map

### `src/systems/player-action.ts` (~20 uses)

Every action handler uses `ctx.playerId` for position, inventory,
equipment, fighter, combat stats, and event emission.

**Change**: Use `ctx.activeEntityId` for position, movement, combat.
For inventory/equipment access, check if the active entity has those
components (summons won't — those actions become no-ops for them).

### `src/systems/fov.ts` (3 uses)

Dirty-check, position lookup, combat stats for `fovRadius`.

**Change**: Use `ctx.playerId` (unchanged purpose — FOV always
follows the hero):

```ts
const heroId = ctx.playerId;
```

### `src/systems/ai.ts` (2 uses + forwarded to helpers)

Death check and position lookup for chase/attack logic.

**Change**: Use `ctx.playerId` for chase target (AI chases the hero).
Also treat `PlayerControlledTag` entities as hostile (attack if adjacent).

### `src/systems/render.ts` (1 use)

Passes `playerId` to `renderer.render()`.

**Change**: Query `CameraTargetTag` instead:

```ts
const [camTarget] = world.cameraTarget;
ctx.renderer.render(ctx.world, camTarget, ctx.map);
```

### `src/rendering/base-renderer.ts` (1 use)

`render(world, playerId, map)` centers camera on player position.

**Change**: Rename parameter to `cameraTarget: EntityId` for clarity.
No logic change — it still looks up position and centers viewport.

### `src/game/game.ts` (many uses)

| Usage | Role | New source |
|-------|------|-----------|
| `buildContext()` | All | Derive from `world.players` + `world.activeTurn` |
| `world.dead.has(this.playerId)` death check | Game identity | `world.players` + `world.dead` |
| `syncPlayerStatus()` | Game identity | `world.players` (always the hero) |
| `requestAutoPath()` / `runAutoPathStep()` | Input target | `world.activeTurn` |
| `attachWorldListeners()` damage interrupt | Game identity | Check against `world.players` |
| `getSerializableState()` / `loadFromState()` | Serialization | Keep private field |

## Implementation Plan

### Phase 1: Add New Tags (non-breaking)

- [x] Add `PlayerControlledTag`, `ActiveTurnTag`, and `CameraTargetTag`
      to `src/components/tags.ts`
- [x] Register all three in `World` constructor with public accessors
- [x] Apply all three to the player entity in `createPlayer()`
      (alongside existing `PlayerTag`)
- [x] Ensure tags are transferred in `world.transferPlayer()` (level transitions)
- [x] Ensure tags are serialized/deserialized in save-load

### Phase 2: Add Turn Cycling Logic

- [x] Add `Game.advanceTurn()` — cycles `ActiveTurnTag` + `CameraTargetTag`
      through `PlayerControlled` entities
- [x] Add `Game.allControlledEntitiesActed()` check — returns true when
      all `PlayerControlled` entities have taken their turn this round
- [x] When only one controlled entity exists, cycling is a no-op
      (identical to current behavior)

### Phase 3: Migrate Systems to Tag-Based Resolution

- [x] `player-action.ts`: Use `ctx.activeEntityId` instead of `ctx.playerId`
      for all input-driven actions; guard inventory/equipment access behind
      component existence checks
- [x] `fov.ts`: Use `ctx.playerId` (hero) — no behavioral change
- [x] `ai.ts`: Use `ctx.playerId` for chase (unchanged)
- [x] `render.ts`: Query `CameraTargetTag` instead of `ctx.playerId`
- [x] `base-renderer.ts`: Rename `playerId` param to `cameraTarget`

### Phase 4: Decouple `Game` Class

- [x] `buildContext()`: Derive `playerId` from `PlayerTag`, add `activeEntityId`
      from `ActiveTurnTag`
- [x] Death check: Uses `PlayerTag` entity (hero) — unchanged
- [x] `syncPlayerStatus()`: Always uses `PlayerTag` entity (hero stats in HUD) — unchanged
- [x] Auto-path: Use `getActiveEntityId()` for pathfinding start
- [x] Event listeners: Hero-damage interrupt stays on `this.playerId`
- [x] Keep `playerId` field for serialization only

### Phase 5: Update TurnContext

- [x] Add `activeEntityId: EntityId` to `TurnContext`
- [x] Keep `playerId` field (hero identity)
- [x] Update `System` consumers to use the appropriate field

### Phase 6: Tests & Validation

- [x] Unit tests: systems work with single-entity setup (regression)
- [ ] Test: adding `PlayerControlledTag` to a second entity enables
      turn cycling (deferred — requires Game integration test harness)
- [x] Test: summon entity receives input when it has `ActiveTurnTag`
- [ ] Test: `CameraTargetTag` moves with `ActiveTurnTag` during cycling
      (deferred — requires Game integration test harness)
- [x] Test: removing `PlayerControlledTag` from summon skips it in cycle
- [x] Test: summon death removes it from the controlled set
- [ ] Test: `PlayerTag` entity death → game over regardless of summons alive
      (deferred — requires Game integration test harness)
- [x] Test: FOV always originates from `PlayerTag` entity
- [x] Test: save/load round-trip preserves all tags and controlled set
- [ ] Integration: full game loop with hero + one summon
      (deferred — requires Game integration test harness)

### Phase 7: Documentation

- [x] Update `docs/plans/ecs-purity-audit.md` Category A as resolved
- [x] Update `docs/architecture.md` — added "Player Identity Tags" section
- [x] Add inline comments explaining the four-tag separation

## Out of Scope (Future Work)

These features build on this plan but require separate plans:

- **Per-entity FOV**: Each controlled entity sees independently.
  Requires per-entity explored/visible tile state on `GameMap`.
- **Multi-character UI**: Inventory/equipment panels for party members.
  Requires UI panel switching, per-entity stat display.
- **Hotseat multiplayer**: Multiple human players on one machine.
  Requires player identity (`playerIndex`), turn indicator UI,
  per-player FOV.
- **Full party-based RPG**: All of the above combined.

## Risks & Mitigations

| Risk | Impact | Mitigation |
|------|--------|-----------|
| Multiple `ActiveTurnTag` entities | Undefined input behavior | Assert exactly-one invariant; `advanceTurn()` is the only mutator |
| No `CameraTargetTag` entity | Renderer crash (no position) | Fallback to `PlayerTag` entity, log warning |
| Summon acts on tile hero can't see | Confusing UX | Camera pans to summon on their turn; summon can only act in hero's FOV |
| Save format change | Breaks old saves | Tags serialize naturally; migration adds missing tags on load |
| Turn cycling adds input lag | Annoying with many summons | Cap controlled entities at a reasonable limit (3-4) |
| `player-action.ts` inventory guard | Summon tries to pick up item | No-op with "cannot do that" message if entity lacks Inventory |

## Complexity Assessment

- **LOC changed**: ~150-200 across 8-10 files
- **Risk**: Low-medium (behavior-preserving for single entity; new capability for multiple)
- **Confidence**: 85% — tag infrastructure exists; turn cycling is the new logic
- **Biggest unknown**: How `player-action.ts` handles actions that require
  components the active entity doesn't have (inventory, equipment).
  Likely just early-return with a log message.
