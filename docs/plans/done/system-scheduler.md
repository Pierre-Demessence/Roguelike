# System Scheduler — Dependency Graph (Architecture Roadmap 1.3)

> DAG-based system scheduler with topological sorting and optional phase grouping.

## Problem

- 4 systems in a hardcoded array — adding more requires knowing the implicit order contract
- No way to express "run after X" or "run before Y"
- System ordering is invisible (not declarative)

## Design

- **New file: `src/ecs/scheduler.ts`** — project-agnostic Scheduler<TCtx> class
- Systems declare optional `runAfter` / `runBefore` arrays (system names)
- Scheduler topologically sorts on first iteration (Kahn's algorithm)
- Stable ordering: systems with no dependency constraints preserve insertion order
- Lazy build: auto-sorts on first `run()` or iteration; invalidated on `add()`/`remove()`
- Game class replaces `systems: System[]` with `Scheduler<TurnContext>`
- Engine iterates scheduler manually (not `scheduler.run()`) to handle mid-tick world swaps

## Tasks

- [x] Create `src/ecs/scheduler.ts` — Scheduler class with toposort, add/remove, iterable
- [x] Extend `System` interface with optional `runAfter?`, `runBefore?`
- [x] Wire scheduler into Game class, replace systems array
- [x] Add dependency declarations to system files
- [x] Update docs + verify build
- [x] Peer review
