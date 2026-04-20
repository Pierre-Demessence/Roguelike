---
post_title: ECS Engine Public Release Strategy
author1: pierre
post_slug: ecs-engine-public-release-strategy
microsoft_alias: n/a
featured_image: n/a
categories: []
tags: [architecture, ecs, engine, release, packaging, monorepo]
ai_note: AI-assisted
summary: Strategy for publishing the ECS engine (code + docs) as a public project while continuing to develop it alongside the private roguelike game that consumes it. Covers five splitting options, a recommended phased migration (subtree mirror → git dep → npm package), and the concrete packaging refactor required.
post_date: 2026-04-17
---

## ECS Engine Public Release Strategy

Long-horizon companion to
[general-purpose-ecs-roadmap.md](general-purpose-ecs-roadmap.md) and
[architecture-roadmap.md](architecture-roadmap.md).

### Status

**Aspirational / backlog.** This document records the options and the
recommended phased path for going public. Nothing here is scheduled; the
recommendation is to do the *packaging refactor* alongside B1
([`../plans/ecs-generic-world.md`](../plans/ecs-generic-world.md)) and
defer actual publication until the engine API stabilizes.

### Goal

Publish the ECS engine (code + docs) publicly so that:

- Others can read, learn from, and potentially use the engine.
- External contributors can (eventually) open issues / PRs on the engine.
- The game repo stays private (unreleased content, WIP features, personal notes).
- Daily development velocity on the game is **not** compromised.

---

## The five realistic options

### Option 1 — Separate public repo, published to npm

Engine lives in its own repo (`@pierre/ecs` or similar), published to the
public npm registry. Game installs it as a normal dependency.

**Workflow per engine change:**

1. Edit engine repo.
2. Tests, commit, push.
3. `npm version patch|minor|major`.
4. `npm publish`.
5. In game repo: `npm install @pierre/ecs@latest`.
6. Commit the lockfile change in the game repo.

| | |
|---|---|
| **Pros** | Cleanest separation. Strict semver. Standard install story (`npm install @pierre/ecs`). Natural path for accepting external PRs. Easy to consume in multiple projects. CI isolation. |
| **Cons** | Release friction is real — every tweak is a publish cycle. Local co-development needs `npm link` / `pnpm link` / workspace hack. You commit to semver discipline (breaking changes force major bumps). Requires an npm account and name that's free. |

### Option 2 — Separate public repo, installed directly from git

Same separation as Option 1, but the game repo depends on a git ref, not an
npm version:

```json
"dependencies": {
  "@pierre/ecs": "github:pierre/ecs-engine#<commit-sha-or-tag>"
}
```

| | |
|---|---|
| **Pros** | Public code + docs without npm account or release ceremony. Pin to a commit for reproducibility. Skip semver discipline until ready. Same clean separation as Option 1. |
| **Cons** | Consumers need git available in CI (usually fine). Versions are SHAs or ad-hoc tags — not semver. Harder to communicate "what's in this release" without explicit tagging. No deprecation warnings. Not a long-term solution — graduate to npm once the API stabilizes. |

### Option 3 — Git subtree with a public mirror

Engine stays **in this repo** (e.g. `packages/ecs/`). A separate public
repo is kept in sync via `git subtree push`.

**Workflow per engine change:** just edit and commit as normal. Periodically
(manually or via a CI job on `main`) run `git subtree push` to publish.

| | |
|---|---|
| **Pros** | **Zero workflow change** — you keep editing in one repo, one commit, one PR. Public code + docs available "for free". No `npm link`, no workspace setup beyond packaging. Ideal when you're still shaping the API. |
| **Cons** | Public repo is effectively **read-only** from the outside. External PRs on the mirror must be manually cherry-picked back into this repo (`git subtree pull` or cherry-pick). CI split is awkward — tests run here, consumers of the mirror re-run them. The mirror can drift if pushes are irregular. Not a great long-term public face. |

### Option 4 — Git submodule

Engine is a separate public repo, included in the game repo as a git submodule at `src/ecs/` (or similar).

| | |
|---|---|
| **Pros** | Full two-way contribution (edit engine repo, submodule tracks it). Clean repo separation. Proper commit history on each side. |
| **Cons** | **Submodules are notoriously painful.** Every contributor must run `git submodule update --init --recursive` after clone and on every pull. Detached-HEAD footguns are common. Tooling (most IDEs, GitHub UI) handles submodules awkwardly. CI config doubles. Path alias resolution (`@/ecs`) gets tricky when the folder is a separate repo. **Recommended against** for a solo/small-team project. |

### Option 5 — Make the whole repo public as a monorepo

Turn **this** repo public, use pnpm / npm workspaces to separate
`packages/ecs/` and `packages/roguelike/` (or `apps/roguelike/`).

| | |
|---|---|
| **Pros** | Simplest local dev (one clone, one install, live-linked workspaces). Other apps/games in the same monorepo can consume `@pierre/ecs` directly. Natural home for docs. Single CI pipeline. |
| **Cons** | **Exposes all game content publicly.** Unreleased features, WIP plans, combat math, loot tables, story ideas — all visible. Most personal / indie projects don't want this. If that's fine, this is easily the best option. Given the repo is currently private (presumably on purpose), this is likely off the table. |

---

## Pros/cons matrix

| Criterion | 1. Public repo + npm | 2. Public repo + git dep | 3. Subtree mirror | 4. Submodule | 5. Monorepo public |
|---|---|---|---|---|---|
| Local iteration speed | Slow (without link) | Slow (without link) | **Fast** | Medium | **Fastest** |
| External contributors | **Easy** | Medium | Hard | **Easy** | **Easy** |
| Versioning discipline | **Strict (semver)** | Loose (SHAs/tags) | Loose (SHAs) | Loose (SHAs) | Loose |
| Keeps game code private | ✅ | ✅ | ✅ | ✅ | ❌ |
| Workflow complexity | High | Medium | **Low** | High | **Low** |
| npm account required | Yes | No | No | No | Optional |
| Docs co-located with engine | ✅ | ✅ | Possible (needs reorg) | ✅ | ✅ |
| Commit history quality (engine) | ✅ (clean) | ✅ (clean) | ⚠️ (filtered) | ✅ | ⚠️ (mixed) |
| Works with VS Code & agents | ✅ | ✅ | ✅ | ⚠️ (submodule quirks) | ✅ |

---

## Recommendation — Phased path

**Start with Option 3, plan to graduate to Option 2, then to Option 1 once
the API is stable.** This matches the project's current state (actively
iterating on the core shape) with the long-term goal (a legit public engine).

### Phase 0 — Prerequisites (required regardless of chosen option)

The current code uses `@/ecs` path aliases and the engine imports freely from
inside the project. To split cleanly into any option, the engine folder must
become a **real package** with its own `package.json`, entry points, and
internal imports.

### Phase 0 — Prerequisites (required regardless of chosen option) ✅ DONE

Executed in [docs/plans/done/ecs-packaging-phase0.md](../plans/done/ecs-packaging-phase0.md).

The current code uses `@/ecs` path aliases and the engine imports freely from
inside the project. To split cleanly into any option, the engine folder must
become a **real package** with its own `package.json`, entry points, and
internal imports.

- [x] **Move `src/ecs/` to `packages/ecs/src/`** (or keep at `src/ecs/` but add
  a `package.json` there — less disruptive for imports).
- [x] **Create `packages/ecs/package.json`** with:
  - `"name": "@pierre/ecs"` (pick a scope you own on npm or plan to).
  - `"version": "0.0.0"` (pre-public — no semver commitment yet).
  - `"type": "module"`, `"main"`, `"types"`, `"exports"` entries.
  - `"private": true` for now (blocks accidental publish).
- [x] **Rewrite imports**: inside `packages/ecs/`, all imports must be
  relative (`./component-store.ts`) — no `@/`. The `@/` alias resolves to
  the game's `src/`; the engine can't depend on it. An ESLint
  `no-restricted-imports` rule now blocks future `@/` leaks as a build error.
- [x] **Set up path alias** in the game's `tsconfig.json` and `vite.config.ts`:
  `"@pierre/ecs": ["./packages/ecs/src"]` (or wherever the engine lives).
  Game code imports `from '@pierre/ecs'` instead of `from '@/ecs/…'`.
- [x] **Move docs**: `docs/technical/ecs/` → `packages/ecs/docs/` (or keep
  a symlink / indirection). The engine repo should ship its own docs.
- [x] **Add a README, LICENSE, CHANGELOG** to `packages/ecs/`. Choose a
  permissive license (MIT or Apache-2.0) if you intend others to use it.
  *(MIT chosen; CHANGELOG deferred until first tagged release.)*
- [x] **Verify build + tests still pass**: `npm run build`, `npm test`.
- [x] **Update [docs/agent/README.md](../agent/README.md)** — the engine path
  has changed; agents need to know.

**This refactor is the unavoidable cost of any split option.** Do it alongside
**B1** ([`../plans/done/ecs-generic-world.md`](../plans/done/ecs-generic-world.md))
since B1 already touches engine boundaries and introduces the last round of
path/import churn. Combining them saves a second big refactor.

### Phase 1 — Option 3: public subtree mirror

Once Phase 0 is done, the `packages/ecs/` folder is a self-contained package.
Publish it to a public repo via subtree:

- [ ] Create a public GitHub repo — e.g. `pierre/ecs-engine` (empty or with
  just a README).
- [ ] Add it as a remote: `git remote add ecs-public git@github.com:pierre/ecs-engine.git`.
- [ ] First push: `git subtree push --prefix=packages/ecs ecs-public main`.
- [ ] Verify: the public repo now contains the full `packages/ecs/` subtree
  (code + docs), with commit history filtered to commits that touched the
  prefix.
- [ ] **Add a GitHub Action** in this repo that runs on push to `main` and
  re-pushes the subtree. Example outline:

  ```yaml
  # .github/workflows/ecs-subtree-mirror.yml
  on:
    push:
      branches: [main]
      paths: [packages/ecs/**]
  jobs:
    mirror:
      runs-on: ubuntu-latest
      steps:
        - uses: actions/checkout@v4
          with: { fetch-depth: 0 }
        - name: Push subtree
          env:
            MIRROR_TOKEN: ${{ secrets.ECS_MIRROR_TOKEN }}
          run: |
            git remote add ecs-public https://x:$MIRROR_TOKEN@github.com/pierre/ecs-engine.git
            git subtree push --prefix=packages/ecs ecs-public main
  ```

- [ ] **Add a notice in the public repo's README**: "This repo is a read-only
  mirror — PRs should be opened against [private-repo-link] or as issues
  here." (Be clear about the one-way nature.)
- [ ] **Link the public repo** from this repo's README so readers know where
  the public face lives.

**Handling accidental drift / manual pushes:**

- The subtree command fails if the public repo has commits not in your
  mainline. If you ever hand-edit the public repo, pull first:
  `git subtree pull --prefix=packages/ecs ecs-public main --squash`.
- Normally, just don't push directly to the public repo. The action handles it.

### Phase 2 — Option 2: install from git

Once the API starts stabilizing (after B1, A1, A2, A3, B3, B4 — i.e. the
"Section A + B short items"), extract into a separate private-→-public repo
for real.

- [ ] Do a proper `git subtree split` (not just push) to create a new branch
  that can be the root of a standalone repo.
- [ ] Push to the public repo as its main branch.
- [ ] **Delete `packages/ecs/` from this repo** (or keep as a submodule — no,
  we rejected that; delete it).
- [ ] In this repo's `package.json`:
  ```json
  "dependencies": {
    "@pierre/ecs": "github:pierre/ecs-engine#<tag>"
  }
  ```
- [ ] Update `tsconfig.json` + `vite.config.ts` to drop the local path alias
  — `@pierre/ecs` now resolves through `node_modules/`.
- [ ] **For local co-development** (when changing engine + game together):
  - Use `pnpm link --global` or `npm link` to link a local checkout.
  - OR use a temporary `"@pierre/ecs": "file:../ecs-engine"` in
    `package.json` during active co-development, reverting to the git ref
    before commits.
  - OR adopt pnpm workspaces with both repos as siblings (more setup).
- [ ] **Set up engine CI** in the public repo — the game repo's tests no
  longer run on engine changes, so the engine repo needs its own test job.
- [ ] Tag engine releases (`v0.1.0`, `v0.2.0`, …) even though they're SHAs
  in package.json — gives humans something to reference.

### Phase 3 — Option 1: npm publish

Once the API is actually stable (after a ~few months of dogfooding, or when
a second consumer appears):

- [ ] Claim `@pierre/ecs` (or chosen name) on npm.
- [ ] `npm version 0.1.0` (or `1.0.0` if you're confident).
- [ ] `npm publish` (consider `--access public` for scoped packages).
- [ ] Remove `"private": true` from engine `package.json`.
- [ ] Switch the game repo's dep to the npm version: `"@pierre/ecs": "^0.1.0"`.
- [ ] Commit to semver discipline:
  - Breaking changes → major bump.
  - New features → minor bump.
  - Fixes → patch bump.
- [ ] Add a deprecation policy to the engine README.
- [ ] Optional: set up automated releases via GitHub Actions + npm tokens
  (semantic-release, changesets, or similar).

---

## Recommended immediate action

- **Now (next chunk of work):** Do Phase 0 (packaging refactor) as part of
  B1's Phase 1-2. This unblocks every future option.
- **After B1 is merged and validated:** Do Phase 1 (subtree mirror). Small
  setup cost, big "public face" win.
- **Defer Phase 2 and Phase 3** until a concrete trigger:
  - Phase 2 trigger: external interest, an issue filed on the mirror, or
    the API stabilizes for ~2 months without breaking changes.
  - Phase 3 trigger: a second project wants to use the engine, or an
    external contributor PR lands, or you want GitHub showing "@pierre/ecs
    has N weekly downloads".

---

## Licensing considerations

Going public requires a license. Since the engine will be consumed, a
permissive license is appropriate.

| License | Notes |
|---|---|
| **MIT** | Most permissive. Standard for small JS/TS libraries. **Recommended default.** |
| **Apache-2.0** | Adds explicit patent grant + contribution clauses. Slightly more boilerplate. Use if patent paranoia matters. |
| **ISC** | Near-identical to MIT, shorter text. Some npm packages prefer it (e.g. npm itself). Fine. |
| **BSD-3-Clause** | Permissive with an explicit "no endorsement" clause. Functionally similar to MIT. |
| **AGPL** | Copyleft. **Avoid** unless you intentionally want to prevent proprietary use. |

Game content (non-engine code — `src/components/`, `src/content/`,
`src/game/`, sprites, art) stays **All Rights Reserved** in the private repo.
Only `packages/ecs/` carries the open-source license.

---

## Documentation strategy when going public

The engine must ship enough docs that someone outside your head can use it.
Currently, [docs/technical/ecs/](../technical/ecs) is good but terse.

Once public:

- [ ] `packages/ecs/README.md` — elevator pitch, install instructions,
  30-line hello-world, links to full docs.
- [ ] `packages/ecs/docs/getting-started.md` — tutorial: register components,
  spawn an entity, run a system, query.
- [ ] `packages/ecs/docs/api/*.md` — API reference for each primitive
  (copy what's in `docs/technical/ecs/` today; that's already a solid base).
- [ ] `packages/ecs/examples/` — runnable examples (e.g. "tiny snake", "turn
  counter") that don't depend on the roguelike. Each example is a minimal
  Vite project or a single HTML file.
- [ ] `packages/ecs/CONTRIBUTING.md` — how to set up the dev env, run tests,
  open PRs. Critical once external contributors arrive.
- [ ] `packages/ecs/CHANGELOG.md` — kept in sync per release.

---

## Common pitfalls to avoid

- **Publishing too early.** Once you're on npm with a version, every
  breaking change costs a major bump and documentation. Wait until the API
  has settled.
- **Mixing engine + game commits.** After Phase 0, enforce "one commit =
  engine OR game, not both". Makes subtree and future extraction clean.
  Exception: when changing an engine API **and** the game's call sites in
  lockstep, a single commit is fine — but keep the scope tight.
- **Letting the public mirror drift.** Either automate the push (CI action)
  or decide "I push manually at least once per release". Drift undermines
  the whole value of publishing.
- **Depending on game-specific types from the engine.** The packaging
  refactor should make this impossible (no `@/` imports in the engine), but
  watch for sneaky type leaks (e.g. `ComponentDef<Fighter>` showing up in
  engine code).
- **Version drift between engine and game.** Once on npm, the game's
  installed engine version can lag. Use automated dep-update tools
  (Renovate, Dependabot) to keep them in sync.
- **Forgetting to publish docs alongside code.** If docs stay in the private
  repo, the public mirror is half-useful. Phase 0 must move docs into
  `packages/ecs/docs/`.

---

## Relationship to other documents

- [architecture-roadmap.md](architecture-roadmap.md) — original
  short-horizon ECS improvements (Tier 1-4).
- [general-purpose-ecs-roadmap.md](general-purpose-ecs-roadmap.md) —
  **aspirational** layered architecture (Core / Modules / App). This
  strategy is the **distribution** counterpart: once the engine is cleanly
  layered, this document is how you ship it.
- [../plans/done/ecs-engine-audit.md](../plans/done/ecs-engine-audit.md) — catalog of
  22 concrete engine improvements (A1-A12, B1-B10).
- [../plans/ecs-generic-world.md](../plans/ecs-generic-world.md) — detailed
  plan for B1. **Phase 0 of this release strategy should be folded into
  B1's checklist** when it's time to implement.
