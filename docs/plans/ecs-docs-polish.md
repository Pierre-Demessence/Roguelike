# Plan: `@pierre/ecs` docs polish pass

## Goal

Make the engine's documentation consistent, discoverable, portable, and
minimally complete. Addresses six findings from the post-rework review.
Two further findings (#7 API-table cleanup, #8 typedoc pipeline) are
deferred to a separate plan — see `docs/plans/ecs-docs-typedoc.md` (to
be drafted when we're ready to ship it).

## Scope and decisions

- **Title convention**: `# <Name>` on the first line, with no source
  path in the title. If a source path is worth surfacing, put it in the
  first paragraph of prose. Matches the new `spatial-structure.md` and
  `tick.md`.
- **Frontmatter**: none. Strip the Microsoft blog-style frontmatter
  from `template.md`.
- **Portability (#6)**: The engine package must not link to any path
  outside `packages/ecs/`. Every `../../../docs/…` cross-repo link is
  removed or inlined.

## Target outcomes

1. Stale `src/ecs/...` paths in core-doc titles corrected to `packages/ecs/src/...`.
2. One consistent title and frontmatter convention across all core docs.
3. README has a Quick Start block (10-line spawn-an-entity example).
4. README has a Learning by example section linking each `examples/*/POSTMORTEM.md`.
5. Every core doc has a See also footer linking to related core / module docs.
6. Every engine-external link removed (no leakage of the consumer repo's layout).
7. (Opt.) `npm run docs:api` generates `packages/ecs/docs/api/` from source.
8. (Opt.) Hand-maintained API tables removed where typedoc now covers them.

## Checklist

### #1 — Correct stale paths in core-doc titles
- [x] `packages/ecs/docs/component-store.md` — fix title path.
- [x] `packages/ecs/docs/event-bus.md` — fix title path.
- [x] `packages/ecs/docs/query.md` — fix title path.
- [x] `packages/ecs/docs/scheduler.md` — fix title path.
- [x] `packages/ecs/docs/template.md` — fix title path (and inline `src/ecs/template.ts` references).
- [x] `packages/ecs/docs/world.md` — fix title path.
- [x] Grep for any remaining `src/ecs/` string in `packages/ecs/docs/**` and replace with `packages/ecs/src/`.

### #2 — Consistent title / frontmatter
- [x] Pick one title convention. **Proposal**: `# <Name>` as first line (no path in title); if a source path is worth surfacing, put it in the first paragraph.
- [x] Strip the Microsoft-style blog frontmatter from `template.md` (`post_title`, `microsoft_alias`, `ai_note`, etc.).
- [x] Normalize all core docs to the chosen convention.
- [x] Normalize the four module READMEs in `src/modules/*/README.md` to match (they currently use `# \`@pierre/ecs/modules/<name>\`` which is fine — confirm or align).

### #3 — Quick Start in README
- [x] Add a "## Quick Start" section between "## Primitives" and "## Supporting Files" in `packages/ecs/docs/README.md` (and mirror a shorter version in `packages/ecs/README.md`).
- [x] Code block: register a component, spawn an entity, query it, move it, destroy it — minimal narrative.

### #4 — Learning by example in README
- [x] Add a "## Examples" section in `packages/ecs/docs/README.md` linking each `examples/*/POSTMORTEM.md` and `examples/README.md`.
- [x] Paths must stay inside `packages/ecs/` (use `../examples/...`).

### #5 — See also footers
- [x] `component-store.md` → link to `query.md`, `template.md`, `world.md`.
- [x] `event-bus.md` → link to `world.md` (lifecycle bus), `tick.md` (flush order).
- [x] `query.md` → link to `component-store.md`, `world.md`.
- [x] `scheduler.md` → link to `tick.md`.
- [x] `spatial-structure.md` → link to `world.md` (enableSpatial), `src/modules/spatial/README.md` (already present — confirm).
- [x] `template.md` → link to `component-store.md`, `world.md`.
- [x] `tick.md` → link to `scheduler.md`, `event-bus.md`, `src/modules/tick/README.md`.
- [x] `world.md` → link to `component-store.md`, `query.md`, `template.md`, `spatial-structure.md`, `tick.md`.
- [x] `extending-the-engine.md` → link to `README.md` (primitives list) — already present at bottom of file.

### #6 — Remove engine-external links
- [ ] `packages/ecs/docs/README.md` line 31 — drop the `general-purpose-ecs-roadmap` reference entirely.
- [ ] `packages/ecs/docs/world.md` line 86 — drop the "See `docs/technical/world.md`" game-specific-subclass link.
- [ ] `packages/ecs/src/modules/spatial/README.md` line 52 — drop the roadmap link from "Future implementations" (keep the prose, remove the cross-repo ref).
- [ ] `packages/ecs/examples/README.md` — drop every `../../../docs/...` link (roadmap, audit, release-strategy). If any prose depends on them, rewrite to be self-contained.
- [ ] Also scrub prose references to game-specific source (`src/game/`, `src/components/`, `src/content/`) from the engine docs — violates the "engine docs must not reference game code" invariant. Known offenders: `component-store.md` line 149, `world.md` lines 9 + 77.
- [ ] Grep after cleanup: `grep -rE '\.\./\.\./\.\./docs/|\.\./\.\./\.\./\.\./\.\./docs/' packages/ecs/` must return zero results.
- [ ] Grep after cleanup: `grep -rE 'src/(game|content|components)/' packages/ecs/docs/` must return zero results.

### Validation
- [ ] `npm run build` from repo root — no breakage.
- [ ] Grep for remaining `../../../docs/` and `src/ecs/` inside `packages/ecs/**` — zero results (exception: grep the term inside fenced code examples that legitimately demonstrate `src/ecs/` has moved).
- [ ] All new in-doc relative links resolve (manual spot check).
- [ ] Peer-review via `runSubagent`; iterate until LGTM.
- [ ] Move this plan to `docs/plans/done/` in the final commit.

## Commit split (Option B — three themed commits)

1. `docs(ecs): fix stale src/ecs paths and normalize title/frontmatter` (#1, #2)
2. `docs(ecs): add quick start, examples, and see-also cross-links` (#3, #4, #5)
3. `docs(ecs): remove engine-external doc links` (#6)

The plan file moves to `docs/plans/done/` in commit 3 (the final commit).

## Deferred

- **#7 + #8 — API-table cleanup + typedoc pipeline**. Separate plan.
  Decision when we draft it: generated `packages/ecs/docs/api/` folder
  is **gitignored** until the engine is mature enough to publish.

## Out of scope

- Rewriting existing prose unless a section becomes factually wrong after
  removing external references.
- Changing engine source code.
- Publishing the package externally (separate effort).
