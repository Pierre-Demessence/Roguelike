# Testing Utilities (4.1)

Provide test infrastructure so systems, combat math, and ECS primitives
can be unit-tested without wiring a full Game + canvas + DOM.

## Subtasks

- [x] Install Vitest and configure (alias, scripts)
- [x] Create `src/test/helpers.ts` with: `createTestMap`, `createMockRenderer`, `createTestContext`, `EntityBuilder`
- [x] Write sample test: World (spawn, query, spatial, destroy)
- [x] Write sample test: combat math (computeCombatStats, dice)
- [x] Verify `npm test` passes
- [x] Update docs (roadmap, codebase, features, agent)
