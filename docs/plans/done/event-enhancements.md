# Event System Enhancements (2.4)

Enhance `EventBus` with three features: (a) handler priorities,
(b) event consumption/stopPropagation, (c) nested flush with depth limit.

## Decisions

- Handler signature: Option A (event, ctx) — ctx has stopPropagation(). Events stay immutable.
- Priority convention: Higher number = runs first (like z-index). Default 0.
- Max nested flush depth: 3 (configurable via flush() param).
- Scope: EventBus internals + handler migration only. No new event types or game features.

## Subtasks

- [x] Phase 1: Enhance EventBus core (priorities, consumption, nested flush, unsubscribe return)
- [x] Phase 2: Migrate handler signatures in combat-log-listener.ts and game.ts
- [x] Phase 3: Write tests (event-bus.test.ts, collocated)
- [x] Phase 4: Verify `npm test` + `npm run build` pass
- [x] Phase 5: Update docs (event-bus.md, roadmap, codebase, agent README)
