# Plan: `@pierre/ecs` docs rework

## Goal

Give each opt-in module its own doc (co-located with source), split the
core-vs-module concerns currently mashed together in `spatial.md`, and
give the tick story a proper home. **Content split only — no prose
rewrite** beyond what's needed to close gaps (new module docs, new core
`tick.md`, split spatial-structure doc).

## Target layout

```
packages/ecs/
  docs/
    README.md                    # central index — lists core docs, points to src/modules/ for module docs
    extending-the-engine.md      # unchanged
    component-store.md           # unchanged (content)
    event-bus.md                 # unchanged
    query.md                     # unchanged
    scheduler.md                 # unchanged
    template.md                  # unchanged
    world.md                     # unchanged
    spatial-structure.md         # NEW — core interface, split from spatial.md
    tick.md                      # NEW — TickInfo / TickSource interface + TickRunner
  src/modules/
    lifetime/README.md           # NEW
    spatial/README.md            # NEW — HashGrid2D + projection helpers (from current spatial.md)
    tick/README.md               # NEW — ManualTickSource + FixedIntervalTickSource
    turn-based/README.md         # NEW — TurnCycler
```

Per user decision:
- Module docs are **co-located** with source via a `README.md` at each
  module root. If a module outgrows a single file later, it gets its own
  `docs/` folder.
- Core docs stay centralized in `packages/ecs/docs/`.
- Central `packages/ecs/docs/README.md` does **not** enumerate every
  module — it just points readers at `src/modules/<name>/` for module
  docs (opt-in discovery).

## Content mapping (what comes from where)

| New file | Source content |
|---|---|
| `docs/spatial-structure.md` | `docs/spatial.md` §"Core Interface", §"Why an interface?" |
| `docs/tick.md` | Current README bullets on `tick-source.ts` and `tick-runner.ts`; expand slightly to cover the per-tick ceremony (already summarized in README). |
| `src/modules/spatial/README.md` | `docs/spatial.md` §"Implementations", §"Projection helpers", §"Future implementations", §"Integration with EcsWorld" |
| `src/modules/tick/README.md` | Current README bullet on `modules/tick/`; JSDoc prose already in `ManualTickSource` / `FixedIntervalTickSource`. |
| `src/modules/lifetime/README.md` | Current README bullet on `modules/lifetime/`; JSDoc prose on `LifetimeDef` / `makeLifetimeSystem`. |
| `src/modules/turn-based/README.md` | Current README bullet on `modules/turn-based/`; JSDoc prose on `TurnCycler`. |

## Central `docs/README.md` changes

- Update Primitives list: replace `spatial-structure.ts` bullet with link
  to `spatial-structure.md`; replace `tick-source.ts` / `tick-runner.ts`
  bullets with single link to `tick.md`.
- Replace "Opt-in Modules" per-bullet descriptions with a short
  paragraph that does **not** enumerate the modules: "Each opt-in module
  ships as a `@pierre/ecs/modules/<name>` subpath export and documents
  itself in its source folder (`packages/ecs/src/modules/<name>/README.md`).
  Browse `src/modules/` for the current catalog." This way adding a
  module doesn't force a README edit.
- Keep "Supporting Files" and "Contributing" as-is.

## Checklist

- [x] Create `docs/spatial-structure.md` (split from current `spatial.md`).
- [x] Create `docs/tick.md` (core: interface + runner).
- [x] Create `src/modules/spatial/README.md` (impl + projections + wiring).
- [x] Create `src/modules/tick/README.md` (two concrete sources).
- [x] Create `src/modules/lifetime/README.md` (def + system factory).
- [x] Create `src/modules/turn-based/README.md` (TurnCycler).
- [x] Delete `docs/spatial.md` (content now lives in `spatial-structure.md` + `src/modules/spatial/README.md`).
- [x] Update `docs/README.md` (new links, shrunk Opt-in Modules section).
- [x] Grep for stale links to `docs/spatial.md` / the old bullet descriptions; fix.
- [x] Build check: `npm run build` from repo root (docs-only change but verifies nothing imported a deleted path).
- [x] Peer-review via `runSubagent`; iterate until LGTM.
- [x] Move this plan to `docs/plans/done/` in the final commit.

## Out of scope

- Rewriting existing core docs (component-store, world, query, scheduler,
  event-bus, template) — pure moves, content untouched (they actually
  don't move — they stay in `packages/ecs/docs/`).
- Changing any source code.
- Adding new examples or API surface.
