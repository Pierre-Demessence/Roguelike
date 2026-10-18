# Project reviews

Five independent, read-only reviews of the project after four months of inactivity and the port to the current `@pierre/ecs` engine. Each runs in its own session and writes one report. A later consolidation session verifies the findings and turns them into `docs/backlog.md` entries and plans; this file and the reports are deleted then.

## Shared rules (every review)

- **Read-only.** The only file you write is your report, `docs/plans/review-<slug>.md`. No other file edits, no git commands that change state, no fixes, no sub-agents unless your review section says otherwise. Running `npx tsc --noEmit`, `npx vitest run`, `npx eslint src` is fine.
- **Read first:** `AGENTS.md`, `docs/agent/README.md`, `README.md`. The engine lives in the sibling repo `../Entity-Cornponent-System-Engine` (installed via `file:`); its `docs/` and the `*.md` files next to its source describe its current API.
- **Docs may be stale.** The code is the source of truth; a doc describing something else is a finding for review 1, not a fact for you.
- **Stay in your lane.** Something outside your scope goes in a short "Out of scope" list at the end of your report, one line each, not investigated.
- **Cite sources:** every claim about code has a `file:line`. Mark what you inferred rather than read or ran.
- **Report format:**
  1. A summary of five lines at most: overall health in your area and the three most important findings.
  2. Findings, most important first. Each one: title, severity (`blocking` / `important` / `minor`), `file:line`, what is wrong, a concrete scenario showing why it matters, suggested direction (not a patch), and rough effort (`S` / `M` / `L`).
  3. Out of scope.
- No praise, no restating what the code does when nothing is wrong. Fewer, verified findings beat many speculative ones.

## Review 1: Project organisation and docs (`review-docs.md`)

Compare the repo with the user's current workflow, read from disk: `I:/Dev/AI/.agents/instructions/pierre-workflow.instructions.md` (sections "Documentation", "Planning", "Git") and `ts.instructions.md` in the same folder. The engine repo's `docs/` and `AGENTS.md` were recently aligned with that workflow and are a reference layout.

- **Layout:** for every file under `docs/`, a verdict: keep, move to (path), merge into (path), or delete, with a one-line reason. Expected targets: `README.md`, `AGENTS.md`, `docs/backlog.md`, `docs/decisions.md`, `docs/roadmap.md`, `docs/<topic>.md`, `docs/plans/`. Group the rule-driven deletions (`docs/plans/done/`, `archived/` folders, `INDEX.md`) as one finding each rather than per file, but flag any file in them holding a decision or open item that must be salvaged first.
- **Open plans** in `docs/plans/` (other than this file): still relevant, partly done, or obsolete? Check against the code.
- **Content accuracy** of the docs that survive (`docs/technical/*`, `docs/gamedesign/*`, `docs/guides/*`, `docs/agent/README.md`, `AGENTS.md`, `README.md`): spot-check their claims against the code and list what is wrong or missing. `AGENTS.md` still references Copilot-era files (`~/.copilot/instructions/`, `taming-copilot.instructions.md`) and bans worktrees; propose its new content in outline.
- **Tooling and hygiene:** `.gitignore` (untracked `.obsidian/` and `.VSCodeCounter/` pollute lint), CI workflows in `.github/workflows/`, husky and lint-staged, ESLint config versus the create-corniflex template (`S:/Dev/Web/Packages/create-corniflex/template`), outdated dependencies (`npm outdated`; report, don't update), line endings (files are CRLF in the working tree with `core.autocrlf=true`).

## Review 2: Architecture (`review-architecture.md`)

How the game code is structured and how it uses the engine.

- **Engine overlap:** game code that reimplements what `@pierre/ecs` or its modules now provide (the engine gained about 150 commits since the game was last touched). Known leads: `vision.dirty` in `src/components/vision.ts` versus engine change detection; the `World` accessor fields versus `getStore(def)`; the camera, input, scheduler, tick and event usage.
- **Boundaries:** module dependencies between `src/` folders (cycles, UI reaching into game internals, rendering knowing game rules), what `src/game/game.ts` (very large orchestrator) should split into, where the state of truth lives (ECS world, Preact signals in `src/ui/store.ts`, `Game` fields).
- **ECS usage:** components holding behavior, systems with hidden ordering dependencies, direct store mutation that bypasses engine invariants (writes to indexed `Position` without `world.move`, see the engine's `world.md`).
- **Extensibility** for what the roadmap needs next (`docs/roadmap/IDEA-BOX.md`, open `docs/plans/`): content registry and data-driven definitions, adding a new action, a new AI behaviour, a new item effect. Which of these is expensive today, and why?
- **Tests as architecture signal:** what is hard to test and why; the role of `src/test/helpers.ts`.
- Do not hunt for individual bugs (reviews 3 and 4 do); report one only if it is caused by a structural problem.

## Review 3: Bugs, game logic (`review-bugs-logic.md`)

Correctness in `src/mechanics/`, `src/systems/`, `src/map/`, `src/content/`, `src/components/`, `src/game/`, `src/config/`, `src/types/`.

- Logic errors, off-by-one and boundary bugs (map edges, empty inventories, zero HP, dead entities still acting or targeted), turn-order and timing bugs (`src/game/game-time.ts`, scheduler, regen), combat and formula mismatches against `docs/gamedesign/combat/*` (report the mismatch; say which side looks wrong), map generation and population determinism (same seed, same result) and unreachable areas, entity lifecycle across level transitions (`transferPlayer`, entities left behind or duplicated).
- Already known and recorded in `docs/backlog.md` (don't re-report): the player-id collision on floor descent and the dev teleport bypassing the spatial index. The port's review checked that `positions.set` keeps the spatial index correct and that no current caller holds a `positions.get` live view across a later move; look for the same class of problem in other components and lifecycle paths instead.
- For each suspected bug, try to confirm it: write the failing scenario as precise steps or a test outline. You may run existing tests; do not add files.

## Review 4: Bugs, persistence, UI and rendering (`review-bugs-ui.md`)

Correctness in `src/persistence/`, `src/ui/`, `src/rendering/`, `src/dev/`, plus test quality across the repo.

- **Persistence:** save/load round-trip completeness (state saved but not restored, or restored inconsistently), IndexedDB and localStorage failure handling, permadeath and character registry consistency, the entity id validation added in the port (`asEntityId`).
- **UI:** stale Preact signals after world swaps (new game, load, floor change), panels or listeners not cleaned up, keyboard and pointer input edge cases, context menus acting on dead or moved entities. The user's UI rules: colorblind-safe (meaning never by color alone), tooltips that work on hover, focus and tap rather than the `title` attribute; report violations.
- **Rendering:** fog of war correctness, camera and viewport edges, minimap consistency with the main view, sprite and autotile resolution fallbacks.
- **Test quality** (whole repo): tests that assert nothing meaningful, depend on implementation details or object key order, or duplicate each other; important untested paths. List the top gaps, not every file.
- For each suspected bug, try to confirm it with precise steps or a test outline. You may run existing tests; do not add files.

## Review 5: Design (`review-design.md`)

A critical view of the project as a whole: the idea, the direction and the long-term plans, not the code quality.

**Brief from the user:** the project started as a one-prompt "make a roguelike" test and grew; its internal ECS became the external engine, so the game is both the engine's showcase and first consumer, and a game the user would like to release one day. The idea box is extremely ambitious; the user wants to implement as much as possible and then see what is fun. Time is ample; the real constraint is Claude Code usage limits. There is no fixed definition of done; one target is something on par with Dungeon Crawl Stone Soup (DCSS), fun and complete enough for a Steam release.

Read `docs/roadmap/IDEA-BOX.md`, `docs/gamedesign/**` (including `research/`), the open `docs/plans/`, `docs/technical/features.md`, and `AGENTS.md` (note its "systems first, content second" rule). Look at the code only to check what is actually built. Answer:

- **Identity:** what would make someone play this instead of DCSS, Caves of Qud, Cogmind or Brogue? Which ideas are distinctive, which are already done well elsewhere, which conflict with each other?
- **Finding the fun:** "build everything, then see what's fun" and "systems first, content second" both test fun last. Is that the right order here? Propose a sequence that tests the riskiest fun questions cheaply and early.
- **Milestones:** a path from today to a Steam release as a few concrete milestones, each with what defines it as done (for example "one complete, fun 30-minute run"). This becomes `docs/roadmap.md`.
- **Idea box triage:** sort the ideas into core to the identity, try early, later, and drop or park, with one line of reasoning each.
- **Engine versus game:** where the game's needs drive the engine well, and where engine work could crowd out game progress.
- **Scope versus budget:** what is realistic under usage limits, and which ways of working (AI-assisted content pipelines, data-driven content, playtesting tools) stretch that budget most.

This review is opinion, not defect-finding: the report format's "severity" becomes "priority" and "effort" stays. Web research on the comparison games is allowed.
