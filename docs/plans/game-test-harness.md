---
title: "Game Integration Test Harness"
created: 2025-07-17
status: backlog
priority: medium
tags: [testing, infrastructure, game]
---

# Game Integration Test Harness

Create a test-friendly way to instantiate `Game` so that orchestration-level
behavior can be unit-tested without real DOM, canvas, or window listeners.

## Problem Statement

`Game`'s constructor requires an `HTMLCanvasElement`, registers global
`window` event listeners, creates `AsciiRenderer` + `TileRenderer`,
sets up auto-save intervals, and loads sprite packs. This makes it
impossible to instantiate in Vitest without heavy mocking.

All existing tests operate at the `World` / system / standalone level.
The orchestration layer (`Game.tick()`, `advanceTurn()`, state machine,
auto-path, save/load flow) has zero automated coverage.

## Motivation

### Blocked tests from player-controlled-camera-target plan

- Turn cycling (`advanceTurn()` + `allControlledEntitiesActed()`)
- Camera panning during summon turns
- Hero death → game over with summons alive
- Full game loop with hero + one summon

### Other high-value test cases

- **Save/Load round-trip**: `getSerializableState()` → `loadFromState()`
- **Auto-path**: step execution, cancellation on enemy/damage/death
- **Level transitions**: `handleDescend()` player transfer, dungeon gen
- **State machine**: menu → playing → dead → menu transitions
- **Turn loop**: pendingAction → systems → events → dirty clear → death check
- **UI sync**: `buildPlayerStatus()` / `flushLogSignal()` push correct HP/stats/equipment
- **Input handling**: key mapping → action dispatch per game state

## Design Options

### Option A: Extract interfaces + inject dependencies

Refactor `Game` constructor to accept interfaces instead of concrete classes:

```ts
interface GameDeps {
  renderer: BaseRenderer;
  canvas: HTMLCanvasElement | null; // null in tests
  registerListeners?: boolean;       // false in tests
}
```

**Pros**: Clean, testable, no mocks.
**Cons**: Larger refactor, changes public API.

### Option B: Factory function with test override

```ts
// src/game/game.ts
export function createGame(canvas: HTMLCanvasElement): Game { ... }

// src/test/helpers.ts
export function createTestGame(): Game { ... }  // mocked canvas + no listeners
```

**Pros**: Minimal production code changes.
**Cons**: Still needs internal mocking or feature flags.

### Option C: `TestableGame` subclass or wrapper

```ts
class TestableGame extends Game {
  constructor() {
    super(createMockCanvas());
    // disable auto-save, listeners, sprite loading
  }
}
```

**Pros**: No production code changes.
**Cons**: Fragile — breaks when `Game` internals change.

## Implementation Plan

- [ ] Decide on approach (A, B, or C)
- [ ] Implement the test harness
- [ ] Write deferred player-controlled tests (4 cases)
- [ ] Write save/load round-trip tests
- [ ] Write auto-path orchestration tests
- [ ] Write state machine transition tests
- [ ] Write level transition tests
- [ ] Document test harness usage in `docs/technical/`
