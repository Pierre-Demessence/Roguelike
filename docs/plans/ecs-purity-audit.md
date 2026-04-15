---
title: ECS Purity Audit — Known Exemptions & Technical Debt
created: 2025-04-12
status: backlog
priority: low
tags: [ecs, architecture, technical-debt]
---

# ECS Purity Audit

Catalogue of places where the codebase deviates from a pure ECS pattern.
None of these are bugs — they are pragmatic choices made for a single-player roguelike.
They become limitations **only if** the game needs multi-entity control, possession mechanics,
or decoupled UI sync.

---

## Category A: Singleton `playerId` (single-player lock-in)

Root cause: `TurnContext.playerId` is a hardcoded `EntityId` field, not discovered via a
`PlayerTag` query. This fans out to every consumer.

| Location | What happens | Pure ECS alternative |
|----------|-------------|---------------------|
| `src/types/system.ts` | `playerId` on `TurnContext` | Query `world.query(PlayerTag)` |
| `src/systems/player-action.ts` | All actions use `ctx.playerId` directly | Query for `PlayerControlled` component |
| `src/systems/fov.ts` | Dirty-check + position lookup via `ctx.playerId` | Query player by tag |
| `src/systems/ai.ts` | Passes `ctx.playerId` to `processAI()` | Query player inside AI or at system level |
| `src/systems/render.ts` | Passes `ctx.playerId` to renderer for camera | Use a `CameraTarget` component or query |
| `src/rendering/base-renderer.ts` | Camera centered on hardcoded player position | Accept a camera component |
| `src/game/game.ts` (death check) | `world.dead.has(this.playerId)` | Query `PlayerTag + DeadTag` |

**What it blocks**: multi-entity control, possession/mind-control, spectator mode, party-based play.

### Resolution ~~(when needed)~~ — DONE

See [player-controlled-camera-target.md](done/player-controlled-camera-target.md) for the full
implementation plan with phased checklist, usage map, and risk analysis.

- [x] Add `PlayerControlledTag`, `ActiveTurnTag`, `CameraTargetTag` tags
- [x] Replace `ctx.playerId` with `ctx.activeEntityId` in player-action system
- [x] Split into `PlayerControlled` (input source), `ActiveTurn` (current turn), `CameraTarget` (view)

---

## Category B: Game state outside ECS

Global metadata stored on the `Game` class rather than as ECS singletons.

| Field | Location | Serialized? |
|-------|----------|-------------|
| `dungeonLevel` | `src/game/game.ts` | Yes |
| `turnNumber` | `src/game/game.ts` | Yes |
| `killCount` | `src/game/game.ts` | Yes |
| `elapsedTime` | `src/game/game.ts` | Yes |
| `state` (playing/dead/paused) | `src/game/game.ts` | Yes |

**Assessment**: Reasonable — these are truly global values that don't belong to any entity.
Forcing them into ECS would be artificial. Keep as-is unless ECS needs to react to them.

---

## Category C: Manual UI signal sync (fragile)

Player status, message log, and game state are manually copied from ECS/Game internals
to Preact signals after each system tick. If any code path forgets to call the sync method,
the UI becomes stale.

| Signal | Sync method | Risk |
|--------|------------|------|
| `playerStatus` | `game.syncPlayerStatus()` | Stale HP/stats in HUD |
| `logMessages` | `game.syncLogMessages()` | Missing combat messages |
| `gameStateSignal` | Manual assignment in multiple spots | UI stuck in wrong state |

### Resolution

Resolved in `docs/plans/reactive-ui-sync.md`:

- [x] Subscribe to `EventBus` events from the UI layer instead of manual sync
  - `TurnCompleted` event + `registerUiSyncListeners()` in `src/ui/ui-sync-listener.ts`
- [x] `playerStatus` and `logMessages` signals now updated via event-driven bridge
- [x] `gameState` signal kept as manual assignment (few, well-defined points — not worth event-driving)

---

## Category D: UI navigation outside ECS

`screenStack` in `src/ui/store.ts` manages screen navigation as a Preact signal stack.

**Assessment**: Acceptable — screen navigation is a pure UI concern with no game-logic
implications. Not worth modeling in ECS.

---

## Priority

None of these require immediate action. They should be revisited when:

1. A gameplay feature requires multi-entity player control (possession, party, etc.)
2. UI sync bugs appear (stale HUD, missing messages)
3. A major architectural refactor is planned

## Checklist

- [x] Audit all systems for `playerId` usage
- [x] Catalogue game state stored outside ECS
- [x] Catalogue UI signal sync points
- [x] Document pure-ECS alternatives for each
- [x] Implement Category A (gameplay demands it — summons support)
- [x] Implement Category C (reactive-ui-sync)
