---
title: "Reactive UI Sync — Replace Manual Signal Copying with Event-Driven Updates"
created: 2025-04-15
status: backlog
priority: medium
tags: [ecs, ui, signals, events, architecture, technical-debt]
depends-on: docs/plans/ecs-purity-audit.md (Category C)
---

# Reactive UI Sync

Replace the manual `syncPlayerStatus()` / `syncLogMessages()` calls scattered
across `Game` with event-driven signal updates, eliminating the risk of stale UI
when a code path forgets to call sync.

## Problem Statement

After each turn the `Game` class manually copies engine state into Preact
signals (`playerStatus`, `logMessages`, `gameState`). Every code path that
mutates relevant state must remember to call the right sync method. Forgetting
a call produces a stale HUD — a class of bug that is silent, intermittent,
and hard to reproduce.

### Current sync call sites

| Method | Call sites | Risk |
|--------|-----------|------|
| `syncPlayerStatus()` | `runSystems()`, `loadFromState()`, `reorderInventory`, `examineEntity()` | Any new action that changes stats/inventory but skips sync → stale HUD |
| `syncLogMessages()` | `runSystems()`, `loadFromState()`, `requestAutoPath()`, `tryAutoSave()` (×2), `examineEntity()` | Any new log write outside those paths → missing messages |
| `gameState.value = …` | 5 assignments in `handleEscape`, `openSaveScreen`, `quitToMenu`, `enterPlayingState`, `runSystems` (death) | Scattered state transitions — hard to audit completeness |

### Why this matters

Every new feature that touches player stats, inventory, or the message log
must discover and replicate the sync pattern. This scales poorly and is the
most common source of "UI didn't update" bugs in ECS-style architectures.

## Goals

1. **Zero manual sync calls** for `playerStatus` and `logMessages` after
   the migration.
2. **Stale UI impossible by construction** — signal updates are triggered
   by events, not manual method calls.
3. **No gameplay changes** — purely architectural, all existing behavior
   preserved.
4. **Incremental migration** — each signal can be migrated independently
   without a big-bang rewrite.

## Non-Goals

- Changing the Preact signal infrastructure itself.
- Migrating `gameState` signal to events (it has few, well-defined
  assignment points and is better left explicit).
- Migrating `inspectedEntities` / `inspectedItems` (demand-driven, not
  per-turn — different pattern).
- Replacing `EventBus` with a different pub/sub mechanism.

## Design

### Strategy: EventBus → Signal Bridge

Introduce a **UI sync listener** module that subscribes to `EventBus` events
and updates signals reactively. The game loop calls `events.flush()` once
per turn — all signal updates happen as a side effect of event dispatch,
not via explicit sync calls.

### Architecture

```
Systems execute
    → world.events.emit(DamageTaken, ItemPickedUp, …)
    → world.events.flush()
        → existing combat-log-listener writes to MessageLog  (priority > 0)
        → NEW: ui-sync-listener reads World → playerStatus signal  (priority 0)
        → NEW: ui-sync-listener checks log.dirty → logMessages signal  (priority 0)
    → syncPlayerStatus() / syncLogMessages() REMOVED
```

**Listener priority**: Combat-log-listener must run at higher priority than
UI sync listeners so that log messages are written _before_ the signal is
copied. UI sync listeners register at default priority (0).

### Phase 1 — Log Messages (lowest risk)

The message log has a clean data flow: events → `MessageLog.add()` →
signal. The `syncLogMessages()` method already just copies recent entries.

**Approach**: Emit a new lightweight `LogUpdated` event after every
`MessageLog.add()` call (or batch: one event per flush cycle). The UI
sync listener subscribes and copies `log.getRecent(50)` into the signal.

#### Batching strategy: per-flush, not per-add

Multiple messages can be logged in a single turn (e.g., attack + damage +
death). Updating the signal after every `MessageLog.add()` call would be
wasteful. Instead, use a **dirty flag + post-flush sweep**:

1. `MessageLog` gains a boolean `dirty` flag, set to `true` by `add()`.
2. After `EventBus.flush()` completes, `ui-sync-listener` checks
   `log.dirty` — if true, copies `log.getRecent(50)` into the signal and
   resets the flag.
3. No new event type needed for the log — the listener piggy-backs on
   `TurnCompleted` (Phase 2) or a dedicated post-flush hook.

This guarantees **exactly one signal update per turn** regardless of how
many messages were logged.

#### MessageLog constructor change

```typescript
// Before:
constructor(maxMessages = 200)

// After:
constructor(maxMessages = 200) // no change needed
// Add a public `dirty` flag:
dirty = false;

add(text: string, opts: AddMessageOptions = {}): void {
  // ... existing logic ...
  this.dirty = true;
}
```

No callback injection required — the listener reads the flag directly.

#### Changes

- [ ] Add `dirty` flag to `MessageLog` — set `true` in `add()`, reset
      after signal sync
- [ ] Create `src/ui/ui-sync-listener.ts` with a `registerUiSyncListeners()`
      function
- [ ] In `ui-sync-listener.ts`, after each flush cycle, check `log.dirty`
      — if true, copy `log.getRecent(50)` into `logMessages.value` and
      reset `log.dirty = false`
- [ ] Wire up `registerUiSyncListeners()` in `Game` constructor (alongside
      `registerCombatLogListeners`)
- [ ] Remove all manual `syncLogMessages()` calls from `Game`
- [ ] Verify: auto-save success/failure messages still appear in log panel
- [ ] Verify: "No path found" message from auto-path still appears

#### Edge case: direct `log.add()` outside event handlers

Some call sites (`tryAutoSave`, `requestAutoPath`) call `log.add()` directly
without going through EventBus. Because the dirty-flag approach triggers on
the next flush/turn cycle, these writes will be picked up automatically —
`log.dirty` is set in `add()`, and the listener checks it after every
`TurnCompleted` event. For writes that happen _between_ turns (e.g.,
auto-save after a turn completes), the signal update happens on the next
turn. If immediate UI feedback is needed for out-of-turn writes, the caller
can invoke `flushLogSignal()` (a small exported helper in
`ui-sync-listener.ts` that checks dirty + copies to signal).

### Phase 2 — Player Status (medium risk)

`syncPlayerStatus()` is more complex — it aggregates data from multiple
component stores (fighter, inventory, equipment, renderable, position) into
a flat `PlayerStatus` object. It needs to run after any mutation that
changes _any_ of those components for the player entity.

**Approach**: Instead of listening to every individual component change event,
use a **coalesced "turn ended" event**. The game loop already has a natural
sync point after all systems run and events flush. Emit a single
`TurnCompleted` event at the end of `runSystems()`, and the UI sync listener
responds by rebuilding `playerStatus`.

#### New event type

```typescript
export interface TurnCompletedEvent {
  type: 'TurnCompleted';
  turnNumber: number;  // useful for debugging / log correlation
}
```

#### Why not per-component `onSet` callbacks?

Using `onSet` on every component store (positions, fighters, inventories,
equipment, renderables) would fire the signal update many times per turn —
once per component write. This is wasteful and would require debouncing.
A single `TurnCompleted` event is simpler, fires once, and matches the
existing sync cadence exactly.

#### Changes

- [ ] Add `TurnCompletedEvent` to `GameEvent` union
- [ ] Emit `TurnCompleted` at end of `runSystems()` (where `syncPlayerStatus`
      currently lives)
- [ ] In `ui-sync-listener.ts`, subscribe to `TurnCompleted` — call the
      player-status-building logic and assign to `playerStatus.value`
- [ ] Extract the status-building logic from `Game.syncPlayerStatus()` into
      a pure function: `buildPlayerStatus(world, playerId, opts) → PlayerStatus`
      in `src/ui/ui-sync-listener.ts` (or a shared util)
- [ ] Remove all manual `syncPlayerStatus()` calls from `Game`
- [ ] Verify: HUD updates after movement, combat, item pickup, level change
- [ ] Verify: Character panel shows correct stats after equip/unequip
- [ ] Verify: Inventory panel updates after item pickup and drop

#### Edge case: `loadFromState()` (initialization, not gameplay)

`loadFromState()` runs once during game load — it restores the World, log,
and game variables, then calls `syncPlayerStatus()` / `syncLogMessages()`.
This is an **initialization** path, not a gameplay turn. It should NOT emit
`TurnCompleted`.

**Decision**: Call `buildPlayerStatus()` and copy log entries directly inside
`loadFromState()`, bypassing the event-driven path. This is the one place
where direct assignment is correct because the World is being restored from
serialized state, not mutated by systems.

```typescript
// In loadFromState(), after restoring world + log:
playerStatus.value = buildPlayerStatus(this.world, this.playerId, this.characterOptions, this.dungeonLevel, this.gameSeconds);
logMessages.value = this.log.getRecent(50).map(m => ({ ...m, id: this.logEntryId++ }));
```

#### Edge case: `reorderInventory` (UI-only, no turn consumed)

Inventory reordering doesn't consume a turn — it doesn't call
`runSystems()`, so no `TurnCompleted` fires. The current code calls
`syncPlayerStatus()` directly.

**Decision**: Have `submitAction()` call `buildPlayerStatus()` directly for
the `reorderInventory` action type. This matches the existing pattern
(immediate sync after a non-turn mutation) without emitting a fake turn
event.

```typescript
if (action.type === 'reorderInventory') {
  // ... reorder logic ...
  playerStatus.value = buildPlayerStatus(this.world, ...);
  return;
}
```

#### Edge case: `examineEntity()` (demand-driven)

`examineEntity()` currently calls both `syncPlayerStatus()` and
`syncLogMessages()`. After migration, it should call `buildPlayerStatus()`
directly (same as reorderInventory). Log sync is handled by the dirty flag
on the next flush.

### Phase 3 — Audit & Cleanup

- [ ] Remove `syncPlayerStatus()` and `syncLogMessages()` methods from `Game`
- [ ] Remove unused imports
- [ ] Add a brief JSDoc to `registerUiSyncListeners()` explaining the pattern
- [ ] Update `docs/plans/ecs-purity-audit.md` Category C checkboxes
- [ ] Add tests (see Testing Strategy below)

### Phase 4 (optional) — `gameState` Signal Guard

Not converting `gameState` to event-driven (see Non-Goals), but add a
lightweight safety net:

- [ ] Add an assertion/dev-mode check that `gameState.value` is consistent
      with `Game.state` after each `runSystems()` call
- [ ] Log a warning if they diverge (catches future bugs where a new state
      transition forgets to set the signal)

## File Impact

| File | Change |
|------|--------|
| `src/types/events.ts` | Add `TurnCompletedEvent` to `GameEvent` union |
| `src/ui/message-log.ts` | Add `dirty` boolean flag, set in `add()` |
| `src/ui/ui-sync-listener.ts` | **New file** — `registerUiSyncListeners()`, `buildPlayerStatus()`, `flushLogSignal()` |
| `src/game/game.ts` | Remove sync methods, emit `TurnCompleted`, wire listener, direct-call `buildPlayerStatus` in load/reorder paths |
| `src/game/combat-log-listener.ts` | No changes |
| `src/ui/store.ts` | No changes (signals stay the same) |

## Risks & Mitigations

| Risk | Likelihood | Mitigation |
|------|-----------|------------|
| Signal update fires at wrong time during flush | Low | UI sync listener registers at priority 0 (default) — runs after combat-log-listener (which should register at higher priority to ensure messages are logged before UI syncs) |
| `TurnCompleted` fires before all component writes | Low | Emit after `clearAllDirty()`, matching current sync point |
| Load-game path doesn't trigger events | Resolved | Call `buildPlayerStatus()` directly in `loadFromState()` (initialization, not event-driven) |
| UI flickers from multiple rapid signal writes | Low | `TurnCompleted` fires once per turn; log uses dirty-flag with single sync per turn |
| `buildPlayerStatus()` is slow and blocks rendering | Low | Keep it synchronous and fast — it only reads component stores (Map lookups), no I/O |
| `playerStatus` is `null` during load transition | Low | Existing UI components already guard against null (`if (!status) return null`); no change needed |

## Testing Strategy

### Unit tests

- `buildPlayerStatus()` with mock World → returns correct stats, equipment,
  inventory
- `buildPlayerStatus()` with dead entity → handles gracefully
- `registerUiSyncListeners()`: emit `TurnCompleted` → `playerStatus.value`
  matches expected snapshot
- `MessageLog.dirty` flag: `add()` sets `true`; after sync, reset to `false`
- Log dirty-flag listener: add 5 messages in one turn → signal updated
  exactly once with all 5 messages

### Integration tests

- Full `runSystems()` cycle with combat → `playerStatus.value` reflects
  damage taken, `logMessages.value` contains combat messages
- `loadFromState()` → both signals initialized correctly without events
- `reorderInventory` → `playerStatus.value` reflects new item order
- Player death during `runSystems()` → `playerStatus` and `logMessages`
  both updated before death screen renders
- Auto-save messages → appear in `logMessages` on next turn cycle

### Manual smoke test

- Play through combat, equip/unequip, pick up items, save/load, die —
  verify HUD, log panel, character panel, inventory panel all update

## Checklist

- [ ] Phase 1: Reactive log messages via `LogUpdated` event
- [ ] Phase 2: Reactive player status via `TurnCompleted` event
- [ ] Phase 3: Audit, cleanup, remove manual sync methods
- [ ] Phase 4 (optional): `gameState` consistency guard
- [ ] Tests pass (`npm test`)
- [ ] Build passes (`npm run build`)
- [ ] Manual play-through verification
