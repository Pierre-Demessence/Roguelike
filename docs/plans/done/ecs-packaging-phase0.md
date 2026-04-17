---
title: ECS Engine Packaging (Phase 0 of Public Release Strategy)
created: 2026-04-18
status: done
priority: medium
tags: [ecs, architecture, packaging, engine-purity, monorepo]
---

# ECS Engine Packaging — Phase 0

## Problem

[src/ecs/](../../src/ecs) is documented as project-agnostic, but nothing in
the build system enforces that. The engine is reachable via the `@/` alias
(which resolves to the game's `src/`), so an engine file that accidentally
did `import { FighterDef } from '@/components/fighter'` would compile and
run without complaint. Convention is the only guard.

To prepare the engine for any public-release option
([ecs-engine-public-release-strategy.md](../roadmap/ecs-engine-public-release-strategy.md)
Phase 0), the engine must become a **real package** — its own folder,
own `package.json`, own import root, and a dedicated alias in the game's
tsconfig / Vite / Vitest configs. Purity then becomes a *build error*, not
a convention.

## Goals

- `packages/ecs/` is a self-contained package consumable via an alias
  (`@pierre/ecs`) by the game.
- Engine code has **zero** `@/` imports (anything would fail at build).
- Game code imports from `@pierre/ecs` (subpath + barrel both work).
- Engine ships its own README, LICENSE, and docs.
- `npm test` + `npm run build` pass unchanged.
- No behavior changes. Pure code motion + config wiring.

## Non-goals

- Publishing to npm (Phase 1+).
- Creating a public git mirror (Phase 1+).
- Splitting into a separate repo (Phase 1+).
- Adopting pnpm / npm workspaces (deferred — bare path alias is enough for now).
- Rewriting the game's existing subpath-style imports to use the barrel
  (not needed; subpath exports preserve current semantics with a trivial
  find/replace).

## Design decisions

### Package name: `@pierre/ecs`

Scoped name reserves room for future packages. `"private": true` blocks
accidental `npm publish`. Real name can change later without API churn.

### Package location: `packages/ecs/`

Canonical monorepo layout; matches the release-strategy doc. Alternative
("leave at `src/ecs/`, just add a `package.json`") is rejected because it
muddles the package boundary with the game's `src/` tree.

### Public API shape: barrel **and** subpath exports

The `exports` field in `packages/ecs/package.json` declares:

```jsonc
{
  "exports": {
    ".": "./src/index.ts",
    "./world": "./src/world.ts",
    "./component-store": "./src/component-store.ts",
    "./spatial": "./src/spatial.ts",
    "./query": "./src/query.ts",
    "./template": "./src/template.ts",
    "./event-bus": "./src/event-bus.ts",
    "./scheduler": "./src/scheduler.ts",
    "./entity-id": "./src/entity-id.ts",
    "./validation": "./src/validation.ts"
  }
}
```

- `packages/ecs/src/index.ts` is a new barrel that re-exports every public
  symbol. It's the **documented** public API for external users.
- Subpath entries preserve the existing game-side import style
  (`from '@pierre/ecs/world'` replaces `from '@/ecs/world'` 1:1),
  making the game-side change a mechanical find/replace.
- Both resolve at TypeScript level via `paths` and at Vite/Vitest level
  via `resolve.alias`.

### License: MIT

Permissive, expected for a hobby engine, compatible with future npm release.

### Docs location: `packages/ecs/docs/`

Engine-specific docs ship with the engine. `docs/technical/ecs/` becomes a
thin pointer. Cross-doc links need one round of updates.

### Alias strategy

- `tsconfig.json` `"paths"`:
  `"@pierre/ecs": ["./packages/ecs/src/index.ts"]`,
  `"@pierre/ecs/*": ["./packages/ecs/src/*"]`
- `vite.config.ts` and `vitest.config.ts` mirror the same two entries.
- Keep the existing `@/` alias for the game's `src/` tree.
- Add an ESLint `no-restricted-imports` rule scoped to
  `packages/ecs/**`: disallow `@/`, `../../src/*`, and any non-relative
  path that leaks out of the package. Turns purity into a lint error.

## Scope / files touched

**New files**

- `packages/ecs/package.json` — name, private, exports, type=module
- `packages/ecs/README.md` — short description + link to docs
- `packages/ecs/LICENSE` — MIT
- `packages/ecs/src/index.ts` — barrel re-export
- `packages/ecs/docs/` — moved from `docs/technical/ecs/`

**Moved (`git mv`)**

- `src/ecs/*.ts` → `packages/ecs/src/*.ts` (~10 source files + tests)
- `docs/technical/ecs/*.md` → `packages/ecs/docs/*.md`

**Modified**

- `tsconfig.json` — add `@pierre/ecs` paths
- `vite.config.ts` — add alias entries
- `vitest.config.ts` — add alias entries
- `eslint.config.ts` — add `no-restricted-imports` rule for
  `packages/ecs/**`
- `package.json` (root) — add `packages/ecs/**` to whatever file-matching
  lists exist (lint-staged globs already cover `**/*.ts`; verify)
- ~20–30 game-side files — `@/ecs/…` → `@pierre/ecs/…` (find/replace)
- `docs/technical/ecs/README.md` → pointer to `packages/ecs/docs/README.md`
- `docs/technical/codebase.md` — update ECS section with new location
- `docs/agent/README.md` — note new engine path for future agents
- `docs/roadmap/ecs-engine-public-release-strategy.md` — tick Phase 0 boxes
- `docs/plans/ecs-engine-audit.md` — no change (items still valid, paths
  update at a later sweep if needed)

## Plan

### Phase 1 — Scaffold the package

- [x] Create `packages/ecs/` directory.
- [x] `git mv src/ecs/*.ts packages/ecs/src/` (preserves history).
- [x] `git mv docs/technical/ecs/*.md packages/ecs/docs/`.
- [x] Write `packages/ecs/package.json` (name, private, type=module,
  exports, main, types).
- [x] Write `packages/ecs/src/index.ts` barrel re-exporting every public
  symbol (World/EcsWorld, ComponentStore, TagStore, SpatialIndex,
  QueryBuilder, EntityTemplate, EventBus, Scheduler, EntityId, validation
  helpers, relevant types).
- [x] Write `packages/ecs/README.md` and `packages/ecs/LICENSE` (MIT).

### Phase 2 — Wire aliases

- [x] Update `tsconfig.json` with `@pierre/ecs` + `@pierre/ecs/*` paths.
- [x] Update `vite.config.ts` with matching `resolve.alias` entries.
- [x] Update `vitest.config.ts` the same way.
- [x] Update `eslint.config.ts` with a `no-restricted-imports` override
  for `packages/ecs/**` disallowing `@/` and parent-dir escapes.

### Phase 3 — Rewrite game-side imports

- [x] Find/replace `from '@/ecs/` → `from '@pierre/ecs/` project-wide.
- [x] Find/replace `from '@/ecs'` → `from '@pierre/ecs'` (barrel form, if
  any appear).
- [x] Handle any type-only imports (`import type {…} from '@/ecs/…'`).
- [x] Verify no engine file contains `@/` (grep for `from '@/`).

### Phase 4 — Verify

- [x] `npm test` — 651+ tests pass (the 19 engine tests should still run
  since they moved with the engine).
- [x] `npm run build` — `tsc && vite build` succeed.
- [x] Grep `packages/ecs/src/**` for any `@/` or `from '\.\./\.\./src`
  escapes; fail the plan if any found.
- [x] Manually run the game in dev to smoke-test HMR + runtime.

### Phase 5 — Docs

- [x] Update `docs/technical/ecs/README.md` → brief redirect note to
  `packages/ecs/docs/README.md`, or delete if redundant.
- [x] Update `docs/technical/codebase.md` ECS section: point to
  `packages/ecs/`.
- [x] Update `docs/agent/README.md` with the new engine path and the
  purity-enforcement rule (ESLint blocks leaks).
- [x] Tick Phase 0 checkboxes in
  `docs/roadmap/ecs-engine-public-release-strategy.md`.
- [x] Move this plan file from `docs/plans/ecs-packaging-phase0.md` to
  `docs/plans/done/ecs-packaging-phase0.md` in the final commit.

### Phase 6 — Peer review

- [x] Run a subagent review:
  *"No edits. Review the ECS packaging refactor for correctness:
  package.json exports cover all public symbols, alias config matches
  across tsconfig/vite/vitest, zero `@/` imports inside `packages/ecs/`,
  all 21 former call sites resolved, ESLint rule blocks future leaks,
  docs updated, history preserved via `git mv`. Return LGTM or
  actionable issues."*

## Risks

| Risk | Likelihood | Mitigation |
|---|---|---|
| Alias mismatch between tsconfig / Vite / Vitest causes partial resolution failures | Medium | Update all three in Phase 2 together; run both `npm test` and `npm run build` before proceeding. |
| `exports` field misses a symbol → runtime error only under one import path | Medium | Phase 4 grep + full test run catches this. Barrel covers most cases; subpath gaps surface as TS errors. |
| `git mv` history detection fails on a rename-threshold edge case | Low | Use `git log --follow` to spot-check. Worst case, the move still works; history is just slightly less clean. |
| A game file uses `import type { EntityId } from '@/ecs/entity-id'` — TS-only import gets missed by the find/replace | Low | Grep for both `from '@/ecs` and `from "@/ecs` after the rewrite. |
| HMR paths break in dev (Vite alias order / specificity) | Low | Alias order: put `@pierre/ecs` before `@` in the config to avoid accidental shadowing. Manually test dev server. |
| ESLint `no-restricted-imports` config syntax mistake locks out valid imports | Low | Test the rule by deliberately adding a bad import to an engine file, running `eslint`, and confirming it errors. Then revert. |
| The lint-staged `eslint --fix` pre-commit hook trips on the large diff | Low | Commit is pure motion; ESLint should be happy. If not, `--no-verify` is not used — fix the rule. |
| `packages/ecs/package.json` triggers an unintended npm install at repo root (workspaces discovery) | Low | Root `package.json` has no `"workspaces"` field; npm treats `packages/ecs/package.json` as just a file. Verify by running `npm install` post-change and checking no new top-level `node_modules/@pierre/` appears. |

## Rollback

This is a pure refactor. If anything goes wrong:

- `git reset --hard HEAD~1` undoes the commit.
- The package structure isn't published anywhere, so no external consumers
  are affected.
- Downstream plans (A1, A3, B3, B4) can proceed against either the old
  `src/ecs/` or the new `packages/ecs/` structure — just slightly more
  churn if this plan lands later.

## Dependencies

- B1 (ECS Generic World Extraction) — **DONE**. This plan
  assumes the engine is already purity-clean, which B1 established.

## Unlocks

- Phase 1 of the public release strategy (subtree mirror) becomes a
  mechanical step (`git subtree push --prefix=packages/ecs …`).
- Future engine PRs can be cherry-picked cleanly to a public mirror
  because the engine is now a contiguous subtree.
- Purity violations become build-time errors, freeing documentation from
  having to re-state the rule.

## Success criteria

1. `packages/ecs/` exists with its own `package.json`, `README.md`,
   `LICENSE`, `src/index.ts` barrel, and relocated engine source.
2. `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, and
   `eslint.config.ts` all agree on the `@pierre/ecs` alias.
3. No `@/` import anywhere under `packages/ecs/src/`.
4. All existing tests pass unchanged (counts the same as before the
   refactor).
5. `npm run build` produces a clean build.
6. Peer review returns LGTM.
