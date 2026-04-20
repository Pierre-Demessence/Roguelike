# Fix duplicate listener accumulation on world swap

## Problem

`Game.attachWorldListeners()` is called on every `startNewGame`,
`loadFromState`, and `startTestRoom`. It subscribes handlers to
`this.events` (a Game-lifetime EventBus that survives world swaps) via
`registerCombatLogListeners`, `registerUiSyncListeners`, and four
inline `this.events.on(...)` calls.

None of these previous subscriptions are detached, so each load stacks
another copy on the bus. After N loads, every combat/UI-sync event is
dispatched to N copies of each handler. Symptoms would include:
duplicated log lines on damage, multiple auto-save triggers per kill,
repeated `closeDynamicPanel` calls, and runaway CPU use on damage/turn
events in a long session with multiple loads.

## Fix (minimal, no engine change)

1. Change `registerCombatLogListeners(bus, log)` to return a composite
   `() => void` unsubscribe that detaches all its internal `bus.on`
   subscriptions.
2. Change `registerUiSyncListeners(events, getContext)` similarly.
3. In `Game`, add `private detachWorldListeners: (() => void) | null`.
   At the top of `attachWorldListeners()`, call and null it. Then
   collect all unsubscribes from the helpers and the four inline
   `events.on(...)` calls, and store the composite.

## Tasks

- [x] Update `registerCombatLogListeners` to collect + return composite unsubscribe.
- [x] Update `registerUiSyncListeners` to collect + return composite unsubscribe.
- [x] Update `Game.attachWorldListeners` to detach previous subscriptions first and track the new composite.
- [x] Call `detachWorldListeners` from `Game.dispose()` so HMR / teardown releases closures over Game state.
- [x] Add a test that loads twice and asserts each event still has exactly one handler fired.
- [x] Validate: `npm test`, `npm run build`, `npm run lint`.
- [x] Peer review via `runSubagent`; fix findings; re-review to LGTM.
- [x] Move plan to `docs/plans/done/` in the fix commit.

## Non-goals

- Not adding `EventBus.clearListeners()` to the engine (that would be a
  broader API change; a local tracker suffices here).
- Not adopting `EcsWorld.clearAll()` — that's a separate, independent
  refactor.
