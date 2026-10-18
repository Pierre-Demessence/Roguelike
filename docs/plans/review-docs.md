# Review 1: Project organisation and docs

Compared against `I:/Dev/AI/.agents/instructions/pierre-workflow.instructions.md` (Documentation, Planning, Git; re-read from disk) and `ts.instructions.md`. The engine repo's `AGENTS.md` and `docs/` were used as the reference layout.

Baseline run for this review (nothing modified): `npx tsc --noEmit` clean; `npx vitest run` 79 files / 877 tests pass; `npm audit --omit=dev` 0 vulnerabilities; `npx eslint .` exits 1 with 5287 errors, **all** in 6 untracked files under `.obsidian/` and `.VSCodeCounter/`, plus 1 warning in `src/ui/components/DevPowerBreakdown.tsx:46` (`react/no-array-index-key`).

## Summary

- Code health is fine (types, tests, lint of `src/` all clean). The documentation is the weak spot: 174 tracked files under `docs/`, of which 132 are `plans/done/` copies, and the live technical docs still describe the pre-extraction codebase (`packages/ecs/`, `src/ecs/`, three classes, "8 tiles", a populator registry that does not exist).
- Most important findings: (1) the technical docs and `docs/agent/README.md` are materially wrong in dozens of places (F1); (2) the doc layout keeps the leftovers the workflow removes (`plans/done/`, `archived/`, `INDEX.md`) and has no `decisions.md` / `roadmap.md` (F2, F3); (3) CI and deploy check out the engine's `main` unpinned, which is how four months of engine drift went unnoticed (F11).
- Smaller but cheap: lint is polluted by two untracked dirs (F10), `.vscode/settings.json` auto-approves `git commit` (F12), README controls table lists keys that do not exist (F6), 28 broken relative links (F7).

## Findings

### F1. Technical docs and `docs/agent/README.md` describe a codebase that no longer exists
- **Severity:** important. **Effort:** L (but F2's consolidation removes most of the rewrite).
- **Evidence (read from docs, checked against code):**
  - `docs/technical/codebase.md:162-181` shows a `packages/ecs/` tree; the engine is a sibling repo consumed via `file:` (`package.json:19`). `:124`/`:131` say "Warrior, Rogue, Mage" / "Human, Dwarf, Elf, Orc, Troll, Construct"; code has 14 classes and 25 races (`src/content/classes.ts`, `src/content/races.ts`, counted by `id:` entries). `:305` turn order omits Regen and CameraFollow. The tree omits `src/dev/`, `src/config/time.ts`, `src/components/{vision,gold-drop}.ts`, `src/systems/{camera,regen,action-executor}.ts`, `src/persistence/{character-registry,storage-provider}.ts`, `src/rendering/{minimap-renderer,autotile-*}.ts`.
  - `docs/agent/README.md:31-36` lists `src/ecs/component-store.ts`, `event-bus.ts`, `spatial.ts`, `query.ts`, `scheduler.ts`, `template.ts`: none exist. `:11` says "zero dependencies" (`package.json:23-26` has `@pierre/ecs`, `preact`, `@preact/signals`). `:43` "Initial 8 tile definitions" (10 `defineTile` calls in `src/content/tiles.ts`). `:73`, `:75-76`, `:79` reference `generators/connectors.ts`, `generation/themes/*`, `population/registry.ts`: none exist (themes live in `src/content/themes/`). `:98` turn order omits CameraFollow (`src/game/game.ts:120-125`, `src/systems/camera.ts:14`). `:102` `core/entity.ts` is `src/game/entity.ts`. `:123` and `:127-132` narrate removed code ("The old `TileType` enum ... have been removed").
  - `docs/technical/systems.md:34-42` registered-systems table lacks CameraFollow. `:50` says `Game.runSystems()` flushes events; the flush is `TickRunner`'s `onBeforeFlush` (`src/game/game.ts:128-146`). `:106-111` describes `handleDescend` then "runSystems() detects the world reference changed"; the code defers via `transitionQueue.replace(() => this.applyDescend())` (`game.ts:538`) applied in `onTickComplete` (`game.ts:149`). The event table (`:55-65`) lacks `ExperienceGained`, `EntityLeveledUp`, `GoldPickedUp`, `TurnCompleted`, `ItemThrown` (`src/types/events.ts:82-121`).
  - `docs/technical/world.md:21-44` store/tag tables omit `goldDrops`, `cameras`, `visions`, `playerControlled`, `activeTurn`, `cameraTag`, `cameraTarget` (`src/game/world.ts:41-57`). `:6`/`:98` link engine docs that moved (see F7).
  - `docs/technical/population.md:33-36` and `:109-111` say populators register via `registerPopulator` / `population/registry.ts` / `built-ins.ts`; none exist (`grep registerPopulator src` finds nothing). `src/map/generation/population/run-population.ts:48` hardcodes `[defaultMonsters, spiceMonsters, defaultLoot, prefabStamp]`, so "How to add a new populator" step 2 cannot be followed. `:86` is history prose ("This replaces the prior `subBudgets`").
  - `docs/technical/save-load.md:30` "Maximum 10 characters" versus `src/persistence/character-registry.ts:11` `MAX_CHARACTERS = 0` (unlimited). `:200-210` documents a legacy 5-slot migration in `src/persistence/legacy-migration.ts`: the file does not exist; only `cleanupLegacyKeys` remains (`src/persistence/storage-provider.ts:52`). `:82-84` describes inferred defaults for tile material ids; tiles are now `{ tileId, visualSeed }`. `:20-21` legacy-mode defaults and `:84-90` migration how-to are pre-1.0 material the project's own rule says not to carry (`src/persistence/migrations.ts:3-4`).
  - `docs/technical/rendering.md:181-182` keyboard shortcuts `i`, `c`, `` ` ``; real keys are `c e i l m` (+ dev `b`) (`src/ui/panel-keys.ts:7-12`).
  - `docs/technical/features.md:29` "JSON localStorage saves" (IndexedDB is the default backend, `docs/technical/save-load.md:3`); `:11`, `:16` race list and "22 base types" (27 `id:` entries in `src/content/base-types.ts`); the table also omits minimap, inspect panels, game clock, ranged weapon list changes.
  - `docs/technical/architecture.md:10`, `:12`, `:51`, `:146` broken links (F7). `:59-115` duplicates `WeaponStats` / `CombatStats` and says "All plans and implementations MUST use these shapes" (`:49`); the copy has already drifted: no `range` / `accuracyFalloffPerTile` (`src/components/equipment.ts:19-32`), no `dualWieldReduction` / `hpRegen` / `mpRegen` / `isDualWielding` (`src/mechanics/combat.ts:58-86`). `:150` "Every entity has position + renderable" is false for the camera entity (`src/game/world.ts:76-81`).
- **Scenario:** a fresh session reads `docs/agent/README.md` first (AGENTS.md sends it there), looks for `src/ecs/scheduler.ts`, finds nothing, and either wastes calls or "restores" the engine into the game. `population.md` leads an agent to write a registry call that does not compile.
- **Direction:** do not patch in place. Apply F2's merge plan: write short topic docs from the code, delete the file tree listings (`codebase.md`, `agent/README.md` key paths), and move invariants into `AGENTS.md`. Never duplicate type shapes into prose; link the source file.

### F2. Doc layout keeps leftovers the workflow removes; no `decisions.md` / `roadmap.md`
- **Severity:** important. **Effort:** L.
- **Evidence:** `docs/` has `INDEX.md`, `archived/`, `plans/done/` (132 files), `gamedesign/research/archived/` (6 files), `technical/`, `roadmap/IDEA-BOX.md`, `agent/README.md`; no `decisions.md`, no `roadmap.md`; `backlog.md` (untracked) holds 2 entries. `git ls-files docs | wc -l` = 174. Workflow, "Structure" table and the sentence "There is no `docs/archived/`, no `docs/plans/done/` and no `INDEX.md`".
- **Scenario:** `rg` over the repo returns stale plans and archived research as if current (e.g. `map-generation-overview.md` says "None are implemented yet"), and an agent following it re-plans work that shipped.
- **Direction:** the workflow's structure table is a base, not a mandate (it says so under "Core directives"); this project keeps two topic folders because its docs have two distinct readers and about 15 topic docs. Target tree (about 19 files instead of 174), per-file verdicts in the table below:
  - Fixed-role files at the root, as in the base: `README.md`, `AGENTS.md`, `docs/{backlog,decisions,roadmap}.md`, `docs/research/` (open research and brainstorms: ideas that need deciding before they can become a plan), `docs/plans/` (open plans only).
  - `docs/technical/` (how the code works; reader: whoever changes code): `architecture.md`, `rendering.md`, `save-load.md`, `auto-path.md`, `map-generation.md`, `sprite-pack-authoring.md`.
  - `docs/gamedesign/` (what the game is meant to do and why; reader: whoever tunes or designs): `combat.md`, `items.md`, `race-class.md`, `power-budget.md`.
  - Dropped: `docs/guides/` (one file), `docs/agent/`, `docs/roadmap/`, `docs/gamedesign/research/` (its two open files move to `docs/research/`), every `archived/` folder, `plans/done/`, `INDEX.md`. The docs map moves into `AGENTS.md` (F8, item 8) so it cannot go stale on its own.
  - Flat `docs/<topic>.md` would also work (the engine repo does that with fewer docs); the folders are kept because they separate the two readers and the rewrite then renames fewer things.

### F3. `docs/plans/done/` (132 files) must go, after a salvage pass
- **Severity:** important. **Effort:** M (the deletion is trivial; the salvage is the work).
- **Evidence:** 29 of the 132 mention `packages/ecs` (engine-owned work that `ada0faf` meant to move but left as stale copies): engine plans such as `ecs-*`, `engine-*`, `example-rung*`, `*-prototype`, `audio-module`, `asset-loader-module`, `pathfinding-module`, `render-canvas2d-v2`, `render-dom-module`, `tick-runner-and-source`, `system-scheduler`, `generic-component-store`. The other 103 are game plans. 28 files still hold unchecked `- [ ]` boxes.
- **Salvage before deleting (checked):**
  - Open items to `docs/backlog.md`:
    - `layer5-population-fixes.md:420-438` — E1 regression snapshot for `default_monsters`, E2 `default_loot` density calibration test, E6 `runTheme` population integration tests, A1 per-(race, class) power on `SpawnTemplate.P`, B3 `pBaseClass` / `pBaseRaceClass` helper, §5.2 cap regression test.
    - `save-load-system.md:274` — quicksave/quickload keybinds.
  - Boxes that look open but are not (do not salvage): `css-modules-migration.md:69-71` (finished per `css-modules-deferred.md`; `FloatingPanel.module.css`, `equipment-grid.module.css`, `item-slot.module.css` exist), `autotile-presets.md:373-376` (`blob47-partial-rotate` exists, `src/rendering/autotile-presets.ts:109`), `reactive-ui-sync.md` (`TurnCompleted`-driven sync exists, `src/game/game.ts:144`), `player-controlled-camera-target.md:241-252` (tests already listed in `docs/plans/game-test-harness.md:20-23`), `material-system.md:311` (depth gating, covered by `docs/plans/early-game-overgear.md`).
  - Engine-owned unchecked work (`example-rung5-card-battler`, `ecs-2d-engine-modules`, `snake-prototype`, `ecs-camera-module`, `generic-component-store`, `engine-m2-promotions`, `ecs-improvements`, `ecs-engine-audit`): not the game's to salvage. The engine repo has `examples/card-battler`, `examples/snake`, `examples/roguelike`; confirm in the engine's backlog, do not copy here.
  - Decisions to test against the `decisions.md` rule ("why this way and not X?"): 35 game and engine plans have a `## Decisions` / `## Design decisions` section: `auto-pathing`, `cavern-void-and-dynamic-bbox` ("locked 2026-04-30"), `character-creation`, `cheat-console`, `context-menu`, `context-menu-submenus`, `dynamic-panel-ids`, `entity-inspect-panel`, `floating-panels`, `floor-schedule` ("what does `runTheme.depth` mean?"), `inventory-context-menu`, `inventory-panel`, `map-gen-layers-followup` (Phase 5 default theme), `minimap`, `panel-improvements`, `panel-launcher`, `race-class` ("Confirmed Decisions"), `rename-defense-to-evasion`, `status-panel`, `test-room`, `tile-hover-click-to-move`, `turn-cycler` ("Location decision — the important part"), `ui-screens`, plus the engine-owned `ecs-*`, `generic-*`, `spatial-index`, `render-canvas2d-v2`, `event-enhancements`, `platformer-prototype`. Expect zero to two keepers each; `turn-cycler`, `cavern-void-and-dynamic-bbox`, `floor-schedule`, `spatial-index` are the likeliest. A Sonnet sub-agent reading these 23 game files is the right tool.
- **Direction:** one salvage session (backlog entries + a few `decisions.md` entries), then one deletion commit naming `docs/plans/done/` per the workflow rule `git log --all -- docs/plans/<name>.md`.

### F4. Archived folders and `INDEX.md`
- **Severity:** minor. **Effort:** S.
- **Evidence:** `docs/archived/ecs-engine-public-release-strategy.md` (353 lines, engine topic, 8 broken links, self-labelled "ARCHIVED 2026-05-06" at `:3`). `docs/gamedesign/research/archived/*` (6 files): `material-compatibility-taxonomy.md:4` "Selected / Implemented", `encounter-power-budget.md` implemented as `src/mechanics/power/encounter-tuning.ts` (`docs/technical/population.md:45-58`), `gold-currency-brainstorm.md` implemented (gold, `features.md:50`), `player-indicator.md` and `tile-stacking-indicators.md` have done plans (`plans/done/player-indicator.md`, `tile-stack-badge.md`), `combat-system-comparison.md` is reference material behind `combat/decisions.md`. `docs/INDEX.md` is a hand-kept index (61 lines) with 4 broken links to the archived files (`INDEX.md:35,36,37,41`) and the "completed plans are in plans/done" pointer (`:50`).
- **Direction:** delete all three groups. `tile-stacking-indicators.md:263` "Approach F ... implemented incrementally": check whether the "Items at Feet" panel half is still wanted; if so, one backlog line (no `ItemsAtFeet` exists in `src`). Nothing else in them is open. Keep `combat-system-comparison.md` only if its table is wanted as a reference, in which case it belongs under the engine/game design topic doc, not `archived/`.

### F5. Open plans: verdicts
- **Severity:** important (two of the six are actively misleading). **Effort:** S.
- `docs/plans/map-generation-overview.md` — **obsolete, delete.** `:273-281` says "None are implemented yet"; layers 1 to 5 all shipped (`docs/plans/done/layer1..5-*.md`; `src/map/generation/`, `src/content/themes/`, `src/rendering/autotile-*`). All 5 links (`:13-21`) are broken. Salvage the "Out-of-scope" list (`:243-258`) into the backlog: vault/boss DSL, theme blends, wandering/respawn populators, theme-conditional loot weights, carve-back connectors, multi-region maps. Also record that the `TileDef` fields `onAttemptEnter`, `onEnter`, `onTurn`, `opensTo`, `revealTo`, `digTo` are shape-only (`src/types/tile-registry.ts:13-27` defines them, no code outside `src/content/tiles.ts:58-83` reads them) — see Out of scope.
- `docs/plans/tile-terrain-evolution.md` — **obsolete, delete after salvage.** Its "Current State" (`:8-16`: `Tile` with `type`/`blocked`/`materialId`, 3 tile types) is pre-registry. Open design worth keeping: tile-feature entities for traps, doors, chests, shrines (`:45-58`), a single `interact` action (`:255-271`), separate component defs per feature (`:239-253`), closed doors as `BlockerTag` entities (`:221-237`). Move the "why" of grid terrain + feature entities to `decisions.md`, the features themselves to the backlog.
- `docs/plans/auto-explore.md` — **still relevant, not started.** `src/mechanics/explore-target.ts` does not exist; `auto-pathing` shipped and the plan builds on it (`docs/technical/pathfinding.md:75-129`). Checklist all unchecked (0/12). Only change needed: re-verify names against `src/game/game.ts` before implementing.
- `docs/plans/early-game-overgear.md` — **still relevant, partly done.** Diagnostic step shipped (5 boxes ticked); the picker is still the symmetric Lorentzian (`src/mechanics/power/item-gen.ts:77-88`, `RACE_FRACTION = 0.5` at `encounter-tuning.ts:61`), so the problem it describes is open. Remaining boxes need the user to play floor 1 (`:231-233`). Keep. Its `Status:` header (`:3`) is the only plan with one.
- `docs/plans/game-test-harness.md` — **still relevant, higher value than it was written for.** There is no `Game` test (`src/game/` has no `game.test.ts`); the player-id collision bug in `docs/backlog.md` is the class of defect it targets. Names are stale: `handleDescend` is now a private wrapper over `applyDescend` plus `transitionQueue` (`game.ts:534`, `:538`), `Game.tick()` is `TickRunner`. Refresh against `game.ts` before use.
- `docs/plans/keybinding-system.md` — **still relevant, not started.** `src/ui/keybinding-registry.ts` does not exist; `mapKeyToAction` still hardcodes arrows only (`src/ui/input.ts:3-12`). Stale name: `engine.ts` (`:32`, `:36`) is `src/game/game.ts`. The plan covers two IDEA-BOX rows (`:3-5`).
- `docs/plans/reviews.md` — keep until the consolidation session, then delete.

### F6. README controls and save notes are wrong
- **Severity:** important (first thing a player or the Steam page reader sees). **Effort:** S.
- **Evidence:** `README.md:16-25` lists vi keys, numpad, `y u b n` diagonals and `1-9` use-item. `src/ui/input.ts:3-12` maps only arrows, `.`, `,`, `g`, `>`, plus F5; `f` ranged targeting (`src/game/game.ts:605`), F6, F7 and panel keys `c e i l m` (`src/ui/panel-keys.ts:7-12`) are real but not listed. `README.md:30-31` "Manual saves use slots 1-4" versus `SLOTS_PER_CHARACTER = 2`, one manual slot (`src/persistence/character-registry.ts:12-14`). `:35` points at `docs/INDEX.md` (F4).
- **Scenario:** a new player presses `h`/`1` and nothing happens. Diagonal movement is not available from the keyboard (only via click-to-move), which also contradicts `docs/technical/pathfinding.md:56` "8-directional ... matches combat resolution" if read as a promise.
- **Direction:** README = what it is, quick start, a 10-line feature list (replacing `docs/technical/features.md`), controls generated from `src/ui/input.ts` and `panel-keys.ts`, engine sibling setup (already correct, `README.md:37-51`), credits (F16).

### F7. 28 broken relative links, 5 stale engine URLs, no gate
- **Severity:** important. **Effort:** S.
- **Evidence** (script run over all `.md` outside `plans/done/`):
  - `docs/technical/architecture.md:10,12,12,12,51,146` → `ecs/README.md`, `../design/*` (folder is `gamedesign/`).
  - `docs/technical/world.md` → `ecs/template.md`, `../design/race-class.md`.
  - `docs/INDEX.md:35,36,37,41` → research files that live in `research/archived/`.
  - `docs/gamedesign/combat/README.md` → `../research/combat-system-comparison.md`; `material-system.md` → `research/material-compatibility-taxonomy.md`; `enhancement-enchantment-system.md` → `../plans/power-budget-system.md` (in `done/`).
  - `docs/plans/map-generation-overview.md` → 5 layer plans (in `done/`); `docs/archived/ecs-engine-public-release-strategy.md` → 8 links.
  - GitHub URLs to engine files that moved to `src/*.md`: `docs/technical/systems.md:29` (`docs/scheduler.md`), `:46` (`docs/event-bus.md`), `:124` (`docs/spatial-structure.md`), `:132` (`docs/query.md`); `docs/technical/world.md:6` (`docs/world.md`). The engine now keeps these as `src/scheduler.md`, `src/event-bus.md`, `src/spatial-structure.md`, `src/query.md`, `src/world.md`.
- **Scenario:** none of these fail loudly; a reader (human or agent) follows the link and gets a 404 or no file. The engine avoids this with a test (`../Entity-Cornponent-System-Engine/scripts/docs.test.ts`, per its `AGENTS.md`).
- **Direction:** after F2 most disappear. Add a tiny vitest that checks relative links in `README.md`, `AGENTS.md`, `docs/**/*.md`. Prefer relative paths into the sibling checkout over GitHub URLs when linking the engine's own guides, or link only the engine README.

### F8. `AGENTS.md` is Copilot-era and partly wrong; proposed new content
- **Severity:** important. **Effort:** M.
- **Evidence:** `AGENTS.md:4` "global instructions in `~/.copilot/instructions/`" and `:30` "`taming-copilot.instructions.md`": that file does not exist on disk (`I:/Dev/AI/.agents/instructions/` has ask-questions, kubernetes-manifests, pierre-workflow, security-and-owasp, ts). `:42-44` bans worktrees, which now conflicts with the workflow's "Worktree tasks" section (a worktree request is permission). It carries no commands, layout or invariants; `docs/agent/README.md` does (F1), but is itself the stale file.
- **Proposed outline** (about 80 lines; the workflow says AGENTS.md is "commands, layout, conventions, invariants, never-do-X, stack facts"):
  1. **What this is.** Roguelike prototype, Preact + Canvas, pre-1.0, engine consumer. Keep "pre-1.0, no external consumers" and `SAVE_VERSION = 0` (never bump) from today's file. Drop the references to `taming-copilot`.
  2. **Overrides of the generic workflow.** Keep: delete the old file when moving a symbol, rename everywhere in one pass, no deprecation, aggregating barrels stay. Worktrees: replace the ban with "branch/worktree only when asked" (the workflow default already says so) — or keep the ban as one line if preferred; decision for the user.
  3. **Commands.** `npm run dev|build|lint|lint:fix|test|test:watch|test:coverage`; pre-commit `CI=1 npx lint-staged`, pre-push `npm test && npm run build`; "needs `../Entity-Cornponent-System-Engine` checked out as a sibling".
  4. **Layout.** One line per `src/` folder: `components/` (1 file = 1 component + def), `systems/`, `mechanics/`, `map/generation/` (+ `population/`), `content/` (data, `loader.ts` registers), `persistence/`, `rendering/`, `ui/` (Preact, `store.ts` signals), `game/` (Game, World, devtools), `dev/`, `test/helpers.ts`. No per-file listings.
  5. **Invariants** (moved from `docs/agent/README.md:91-151`, each re-verified): no enums / `erasableSyntaxOnly` (`tsconfig.json:30`); `@/` alias in three configs; import components from `@/components`; positions change through `world.move` only (`docs/technical/systems.md:124-126`); turn order PlayerAction → AI → Regen → FOV → CameraFollow → Render; engine code never edited from here (engine `AGENTS.md`: "Never edit or commit in a repository other than this one" applies in reverse); tests collocated; sprite-pack key lookup order; equip-slot helpers; random enhancement cap `ceil(floor / 2)`. The very long sprite/chromakey/tint paragraphs (`agent/README.md:109-152`) belong in `docs/rendering.md`, not AGENTS.md.
  6. **Dev-only tools.** Power-budget overlay (`b`), DevTools panel, dev teleport: one line each, details in `docs/power-budget.md`.
  7. **UI rules** pointer (colorblind-safe, tooltips not `title`) — these are global; only add the project-specific tooltip component (`src/ui/components/ItemTooltip.tsx`, `MapTooltip.tsx`).
  8. **Docs map**: the two folders and the fixed-role files of F2, one line each. This replaces `INDEX.md`; it lists folders and purpose, not every file.
  9. **Prototype phase.** Keep "systems first, content second" until review 5 and `docs/roadmap.md` replace it; it is a product decision living in a conventions file.
  10. Claude Design canvas URL: none exists yet; add when the first canvas is created.

### F9. Design docs are stale or inconsistent with shipped behaviour
- **Severity:** important for `power-budget.md`, minor for the rest. **Effort:** M.
- **Evidence:**
  - `docs/gamedesign/power-budget.md:205-216` and `:392` describe floor budgets split into enemy/loot/hazard sub-budgets; `:430-440` defers the encounter-locality problem. The shipped model is per-encounter parity with `D(depth)` per monster and `LOOT_FACTOR` (`docs/technical/population.md:45-58`, `src/mechanics/power/encounter-tuning.ts:16-75`). The header still says "design proposal ... Formulas intentionally symbolic" (`:3`).
  - `docs/roadmap/IDEA-BOX.md`: 39 struck-through `✅` rows (violates "done items are deleted"); open rows that are done: "Right-click context menu" (`:134`, bold, shipped, `features.md` row), "Ranged combat" (`:15`, V1 shipped), "Deterministic seeding" (`:164`, `worldSeed` exists, `game.ts:~660`), "Procedural gen variety" (`:107`, cellular automata shipped); `:201` "Last updated". Two rows are now plans: "Keybind reference panel" (`:122`) and "Input remapping" (`:152`).
  - `docs/gamedesign/research/ai-behaviors.md:14` "greedy step-toward-target with diagonal/axis fallback" versus A* via `findMapPath` (`src/systems/ai.ts:114`, `docs/technical/pathfinding.md:47-53`).
  - `docs/gamedesign/research/map-generation.md:3-22` "Current State: room-corridor `generateDungeon`" is the pre-Layer-3 state; limitations listed (no loops, no biomes, no hazards) are partly solved by the shipped pipeline.
  - Spot-check of the combat docs found no drift: hit chance, constants and formulas match (`docs/gamedesign/combat/combat-formulas.md:25` versus `src/mechanics/combat.ts:207`, `src/config/constants.ts:18-21`).
- **Direction:** rewrite `power-budget.md` to the shipped parity model (merge the tuning table from `population.md`); prune IDEA-BOX when review 5 triages it; fix or drop "Current State" sections.

### F10. `npm run lint` is red because of untracked editor folders
- **Severity:** important (blocks a clean baseline for every later session). **Effort:** S.
- **Evidence:** `.gitignore` has no `.obsidian/` or `.VSCodeCounter/` (`.gitignore:1-25`); `git status` shows both untracked; `npx eslint .` reports 5287 errors in `.obsidian/{app,appearance,core-plugins,graph,workspace}.json` and `.VSCodeCounter/2026-06-06_20-40-22/results.json` (jsonc formatting). `@antfu/eslint-config` honours `.gitignore`, which is why `dist/`, `coverage/` are not linted (`eslint.config.ts:6` only lists `docs/**`, `coverage/**`).
- **Scenario:** `npm run lint` fails at the pre-existing baseline, so "no new problems" cannot be checked by exit code, and husky/CI-style runs on a dev machine fail for reasons unrelated to the change.
- **Direction:** add both folders to `.gitignore` (do not add them to the ESLint `ignores`; the gitignore also stops them being committed by `git add -A`). Then the only remaining baseline item is the one `react/no-array-index-key` warning.

### F11. CI and deploy check out the engine's `main`, unpinned, and deploy is ungated
- **Severity:** important. **Effort:** S–M.
- **Evidence:** `.github/workflows/ci.yml:31,56,76` and `deploy.yml:31` use `actions/checkout` with `repository: Pierre-Demessence/Entity-Cornponent-System-Engine` and no `ref:`. The engine's `AGENTS.md` ("Status: pre-1.0") states that dependents "pin a git commit" and breaking changes are made freely. The game was left four months against ~150 engine commits and needed a port commit (`33d3006`). `deploy.yml` runs on every push to `main` and does not depend on CI (no lint/test step; `npm run build` only type-checks).
- **Scenario:** an engine breaking change lands; the next unrelated game push either breaks CI for a reason the game commit did not cause, or silently ships to Pages. Conversely a green CI today proves nothing about the commit the developer tested locally against.
- **Direction:** pin the engine with `ref: <sha>` in all four checkouts (document "bump the pin when porting" in `AGENTS.md`), make `deploy` run the same lint/test/build steps or `needs` the CI jobs. Merging the three CI jobs into one (as `create-corniflex/template/.github/workflows/ci.yml` does) would cut three `npm ci` runs; optional. Also: `permissions`, concurrency, 10-minute timeouts and `actions/*@v4` pins are fine.

### F12. `.vscode/settings.json` auto-approves `git add` and `git commit`
- **Severity:** important. **Effort:** S.
- **Evidence:** `.vscode/settings.json:2-5` sets `chat.tools.terminal.autoApprove` for `git add` and `git commit`; the file is tracked (`git ls-files .vscode`).
- **Scenario:** the workflow says repository operations need an explicit request every time; this setting removes the only prompt that enforces it for Copilot terminal tools, and ships to anyone who opens the repo.
- **Direction:** remove the key (user settings are the place for a personal preference, if wanted at all). The rest of the file matches the template (`create-corniflex/template/.vscode/settings.json`) except `files.eol` is `\n` here too and `json.schemas` for the sprite pack, which is project-specific and fine.

### F13. Line endings: LF in the index, CRLF in the working tree, no `.gitattributes`
- **Severity:** minor. **Effort:** S (needs the user's go-ahead: it rewrites the working tree).
- **Evidence:** `git config core.autocrlf` = `true`; `git ls-files --eol` over the repo: 321 files `i/lf w/crlf`, 156 `i/lf w/lf`, 4 `i/lf w/mixed` (`src/content/loader.ts`, `src/ui/screens/LoadScreen.module.css`, `src/ui/screens/MainMenu.module.css`, `docs/plans/done/autotile-blob47.md`). `.vscode/settings.json` forces `files.eol: "\n"`, so files saved by the editor flip to LF in the working tree, which is the origin of the mixed files. No `.gitattributes` in this repo or in the engine. The engine repo has the same shape (8103 `-text` files there are binary/lockfile entries; 1043 `w/crlf`).
- **Scenario:** harmless for lint (antfu does not enforce `linebreak-style`) and the index is LF, so diffs are clean. The cost is "LF will be replaced by CRLF" warnings, and shell scripts under `.husky/` being CRLF in the working tree (`.husky/pre-commit` is `w/crlf`) which only works because Git Bash tolerates it.
- **Direction:** add `.gitattributes` with `* text=auto eol=lf` and set `core.autocrlf=false` (or `input`) so working-tree and editor settings agree. Do it once, in its own commit, in both repos.

### F14. ESLint config and package scripts versus the create-corniflex template
- **Severity:** minor. **Effort:** S (after user approval; the workflow forbids changing the config unasked).
- **Evidence** (`eslint.config.ts` here versus `S:/Dev/Web/Packages/create-corniflex/template/eslint.config.ts`):
  - `import-x/resolver` legacy key (`eslint.config.ts:27-31`) versus `resolver-next` + `createTypeScriptImportResolver()`; the dependency `eslint-import-resolver-typescript` is present in both.
  - No `partitionByComment` on perfectionist rules (template has it on imports/interfaces/objects; the "comment line starts a new sorting partition" convention in the template `AGENTS.md` assumes it).
  - `sort-objects` is `natural` here, `alphabetical` in the template; `sort-array-includes` rule absent; `type: 'app'` absent.
  - Intentional project extras that should stay: `react: true` plus Preact rule overrides (`:42-55`), `sort-classes` / `sort-exports`.
  - `package.json` has no `engines` field (template: `^20.19.0 || >=22.12.0`), `build` is `tsc && vite build` (`tsconfig.json:25` has `noEmit`, so equivalent), no separate `typecheck` script. Husky pre-push runs tests and build but not lint (CI does).
  - `.markdownlint.json` / `.markdownlintignore` exist but nothing runs markdownlint (no script, not in CI, not in lint-staged, `eslint.config.ts:7` has `markdown: false`); they only serve a VS Code extension, and the plans claim "markdownlint clean" (`map-generation-overview.md:35`).
  - ESLint ignores all of `docs/**` (`:6`), so `ts` snippets in docs are never checked.
- **Direction:** diff and ask before touching. Probably worth adopting: `resolver-next`, `partitionByComment`, `engines`. Decide whether markdownlint should be a real gate (then wire it) or deleted.

### F15. Dependencies: nothing urgent
- **Severity:** minor. **Effort:** S.
- **Evidence:** `npm outdated`: within-range updates available for vite `8.0.3→8.3.4`, preact `10.29.0→10.29.8`, `@preact/signals` `2.9.0→2.11.3`, vitest + coverage + ui `4.1.2→4.1.11`, eslint `10.2.0→10.12.0`, `@antfu/eslint-config` `8.0.0→8.3.0`, others. Majors available: `@antfu/eslint-config` 9.5.1, `@eslint-react/eslint-plugin` 5.26.0, preact 11.0.1, vitest 5.0.3, jsdom 30.1.2, typescript 7.0.2, lint-staged 17.6.0. `npm audit --omit=dev`: 0. Full `npm audit`: moderate advisories in dev tooling only (`@babel/core` <=7.29, `@humanfs/node` <0.16.8, `@vitest/mocker` <=4.1.10, therefore vitest, `@vitest/ui`, `@vitest/coverage-v8`); `npm audit fix` is offered.
- **Direction:** run `npm update` (semver-safe) plus `npm audit fix` in one dependency commit; leave the majors (TypeScript 7 and Preact 11 especially) to a deliberate session. No renovate/dependabot config exists; one weekly dependabot entry would have surfaced this earlier.

### F16. Asset credits have no licence information
- **Severity:** important before any release, minor today. **Effort:** S.
- **Evidence:** `docs/CREDITS.md` is 3 bare URLs (rltiles, game-icons.net, OpenGameArt "Dungeon Crawl 32x32 tiles"); `public/sprite-pack.json:3-15` uses two atlases (`tileset-project-utumno-full.png`, `tileset-kenney.png`) and neither Kenney nor Project Utumno appears in `CREDITS.md`. No author, licence, or "modified" notes. Inferred (not verified here): game-icons.net is CC BY 3.0 (attribution mandatory) if any of its icons ship; `public/icons.svg` is the only candidate.
- **Scenario:** a Steam submission or a public Pages link without correct attribution is a licence breach.
- **Direction:** one table (asset, author, licence, source URL, where used) in the README credits section; verify each licence at the source.

### F17. Doc style violations (small, mechanical)
- **Severity:** minor. **Effort:** S.
- **Evidence:** YAML frontmatter and `last-updated` on a plain doc (`docs/agent/README.md:1-5`); stamps and statuses: `docs/gamedesign/power-budget.md:3`, `enhancement-enchantment-system.md:3` ("design draft (2026-04-25)"), `combat/decisions.md:3` ("resolved 2025-04-12"), `roadmap/IDEA-BOX.md:201`, 5 research files with `**Date**` headers; history prose ("previously conflated", `architecture.md:24`; "formerly", `population.md:86`; "old direct-call code", `systems.md:68`; `agent/README.md:123`). `docs/backlog.md` entries are 3 to 4 lines each; the workflow asks for one line plus `file:line`.
- **Direction:** fix as part of F2's rewrites; nothing to do separately.

## Layout verdicts (required by the brief; files outside `plans/done/`)

| Path | Verdict | Reason |
| --- | --- | --- |
| `README.md` | keep, rewrite | F6; add feature list and credits |
| `AGENTS.md` | keep, rewrite | F8 |
| `docs/CREDITS.md` | merge into `README.md` | F16; three bare URLs |
| `docs/INDEX.md` | delete | hand-kept list that duplicates the tree; 4 broken links (F4); the `AGENTS.md` docs map replaces it |
| `docs/backlog.md` | keep | receives F3, F5 and IDEA-BOX salvage |
| `docs/agent/README.md` | merge into `AGENTS.md`, delete the folder | stale key paths; invariants move to AGENTS.md, sprite/tint paragraphs to `docs/technical/rendering.md`, power overlay to `docs/gamedesign/power-budget.md` |
| `docs/archived/ecs-engine-public-release-strategy.md` | delete | engine topic, superseded, 8 broken links |
| `docs/gamedesign/combat/README.md` | merge into `docs/gamedesign/combat.md` | accurate; fold flow summary and risks together |
| `docs/gamedesign/combat/attributes.md` | merge into `docs/gamedesign/combat.md` | accurate |
| `docs/gamedesign/combat/combat-formulas.md` | merge into `docs/gamedesign/combat.md` | accurate, matches `combat.ts:207` |
| `docs/gamedesign/combat/decisions.md` | merge into `docs/decisions.md` | passes the "why not X" test (stat−10, hit floor); drop the date |
| `docs/gamedesign/enhancement-enchantment-system.md` | merge into `docs/gamedesign/items.md` | design shipped (`src/content/enchantments.ts`); drop "draft" status |
| `docs/gamedesign/material-system.md` | merge into `docs/gamedesign/items.md` | 64 lines, same topic |
| `docs/gamedesign/power-budget.md` | keep in place, rewrite | F9; absorb tuning table from `population.md` |
| `docs/gamedesign/race-class.md` | keep in place | topic doc; refresh counts |
| `docs/gamedesign/research/ai-behaviors.md` | move to `docs/research/ai-behaviors.md` | open research (options A to D undecided); fix `:14` |
| `docs/gamedesign/research/encounter-locality.md` | move to `docs/research/encounter-locality.md` | open problem with candidate solutions (§4-6); delete once review 5 / roadmap decide |
| `docs/gamedesign/research/map-generation-architecture.md` | merge into `docs/technical/map-generation.md` | `:640` already marks parts "Implemented"; keep layers and contracts, drop research voice |
| `docs/gamedesign/research/map-generation-pipeline.md` | merge into `docs/technical/map-generation.md` | step contracts and ordering invariants are living behaviour |
| `docs/gamedesign/research/map-generation.md` | delete after salvage | "Current State" is obsolete; Part 5 tiers (`:396-424`) and unbuilt algorithms (WFC, BSP, drunkard's walk) become backlog lines |
| `docs/gamedesign/research/ranged-combat.md` | delete after salvage | V1 shipped (`plans/done/ranged-combat-v1.md`); V2 ammo/quiver, enemy ranged AI, reach to backlog |
| `docs/gamedesign/research/archived/*` (6 files) | delete | F4 |
| `docs/guides/sprite-pack-authoring.md` | move to `docs/technical/sprite-pack-authoring.md` | accurate against `autotile-presets.ts:109` and the schema; drops a one-file folder |
| `docs/plans/auto-explore.md` | keep | F5 |
| `docs/plans/early-game-overgear.md` | keep | F5 |
| `docs/plans/game-test-harness.md` | keep, refresh names | F5 |
| `docs/plans/keybinding-system.md` | keep, fix `engine.ts` | F5 |
| `docs/plans/map-generation-overview.md` | delete after salvage | F5 |
| `docs/plans/tile-terrain-evolution.md` | delete after salvage | F5 |
| `docs/plans/reviews.md` | delete at consolidation | per its own header |
| `docs/roadmap/IDEA-BOX.md` | merge into `docs/backlog.md` (open ideas, one line each) and `docs/roadmap.md` (milestones from review 5) | F9; delete the 39 done rows |
| `docs/technical/architecture.md` | keep in place, rewrite (absorbs `world.md` and `systems.md`) | keep identity tags (`:22-45`); drop combat interface copy and invariant list |
| `docs/technical/world.md` | merge into `docs/technical/architecture.md` | rewrite store tables from `src/game/world.ts` |
| `docs/technical/systems.md` | merge into `docs/technical/architecture.md` | rewrite for `TickRunner` + `transitionQueue`; the "why input-gated" argument (`:81-103`) goes to `decisions.md` |
| `docs/technical/rendering.md` | keep in place | sprite lookup order and autotile are good; fix shortcut line `:181`; "UI Layer Strategy" decision (`:166-197`) to `decisions.md` |
| `docs/technical/save-load.md` | keep in place, trim | delete legacy-migration, "Adding a migration" (pre-1.0 rule), history sentences |
| `docs/technical/pathfinding.md` | rename to `docs/technical/auto-path.md`, trim | keep auto-path controller and interrupt table; the A* summary duplicates the engine module README |
| `docs/technical/population.md` | merge into `docs/technical/map-generation.md` | fix registry claims; tuning table to `docs/gamedesign/power-budget.md` |
| `docs/technical/codebase.md` | delete | stale tree; folder listing + `AGENTS.md` layout replace it |
| `docs/technical/tech-stack.md` | delete | 15 lines restating `package.json` |
| `docs/technical/features.md` | delete | status table with stale claims; 10-line list goes to README |
| `docs/plans/done/**` (132) | delete after salvage | F3 |

New files to create: `docs/decisions.md` (from the sources named above, expect under 15 entries), `docs/roadmap.md` (from review 5).

## Out of scope (not investigated)

- `src/types/tile-registry.ts:13-27` fields `onEnter` / `onTurn` / `onAttemptEnter` / `opensTo` look unread outside `src/content/tiles.ts`; the volcanic theme places lava (`src/content/themes/volcanic.ts`), so lava and chasm tiles may have no gameplay effect. Review 3.
- `docs/backlog.md` bug 1 and 2 were not re-verified (reviews 3 and 4).
- `public/sprite-pack.json:5,11` atlas URLs are absolute (`/sprites/...`) while the code prefixes `BASE_URL` (`src/rendering/sprite-loader.ts:18`); check the Pages deploy actually loads sprites at `/Roguelike/`. Review 4.
- The engine repo ships `examples/roguelike`; whether it duplicates or depends on this game is an engine question (review 2 / 5: engine versus game).
- `DevPowerBreakdown.tsx:46` index-as-key warning: pre-existing, left as is.
- `AGENTS.md:30-31` conflict between "Override the conservative defaults" and the global workflow's "Surgical changes" is intentional for pre-1.0; revisit at 1.0 (not a finding).
