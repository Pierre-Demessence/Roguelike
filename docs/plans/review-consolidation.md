# Review consolidation

Status: approved. Phase A in progress; A1-A10 done, A11 in progress (ESLint part committed, dependencies next).

Consolidates the five reports `docs/plans/review-{docs,architecture,bugs-logic,bugs-ui,design}.md` (brief: `docs/plans/reviews.md`). Every finding was re-checked against the code by three read-only passes; corrections and rejections are in section 1. This file is the plan for Phase A; Phases B and C are carried by `docs/roadmap.md` (M0) and `docs/backlog.md` once Phase A is done. The last Phase A step deletes the five reports, `reviews.md` and this file.

## 1. Verification outcome

Almost everything holds. The defect findings of reviews 2, 3 and 4 are all confirmed at the cited lines. Corrections:

| Finding | Verdict | Reason |
| --- | --- | --- |
| docs F1: `codebase.md:162-181` has a `packages/ecs/` tree | rejected | `codebase.md` is 153 lines with no such tree; `packages/ecs` appears only in `docs/archived/`. The rest of F1 holds (turn order is at `codebase.md:148`). |
| docs F9: IDEA-BOX "Deterministic seeding" is done | rejected | `worldSeed` is only saved; generation draws `Math.random()` (`src/map/game-map.ts:196`), as reviews 2 (F8) and 3 (F6) say. The row stays open. |
| docs F10: lint has 5287 errors from `.obsidian/` + `.VSCodeCounter/` | corrected | Today `npx eslint .` gives 5 errors, all `.obsidian/*.json`; `.VSCodeCounter/` and `.playwright-mcp/` are empty. Still worth the `.gitignore` lines. |
| docs F9: other open-but-done IDEA-BOX rows | corrected | Context menu done; ranged combat done except spells; cheat console is a GUI, not a text console; procedural variety has cellular automata only. |
| docs F3 / F17 counts | corrected | 28 done plans have a decisions heading (not 35); 4 `**Date**` headers (not 5). Immaterial. |
| docs out-of-scope: sprite atlas URLs break under the Pages base path | rejected | `resolveAssetUrl` prefixes `BASE_URL` to root-relative URLs exactly once (`src/rendering/sprite-loader.ts:14-22`). |
| arch F4: `playerStatus` rebuilt in four places | rejected as drift | One `buildPlayerStatus` function with four call sites, not four copies. The rest of F4 holds; `state`/`gameState` are written in pairs in 5 places, not 7. |
| arch F6: `persistence` depends on `MessageLog` | corrected | `save-load.ts:5` imports only the `Message` type; the duplicate log lines and ordering bug hold. |
| arch F7: `ItemEffect` union | corrected | It is a single-literal interface today; the many-files cost holds. |
| arch F15: four key listeners | corrected | Three `keydown` listeners plus `KEY_MAP`; the split holds. |
| arch F16: `SavedWorldData` omits camera tags | corrected | `cameraTarget` is present; `cameraTag`, `visions`, `cameras` are missing and `nextId` is stale. |
| ui F12c: three different save-key patterns | mostly rejected | Two are identical and the third matches `_tmp` keys on purpose. Kept: duplicated `MANUAL_SAVE_SLOT`, and `createMetadata` defaulting to `'adventure'` while the default mode is `'permadeath'`. |
| ui F12f: `quitToMenu` autosave logs into the wrong log | rejected | `quitToMenu` keeps `this.log`; the line lands elsewhere only if a new game starts within the save's await. Not worth an entry. |
| ui F4: canvas "CSS-stretched to 100%" | confirmed | `src/style.css:22-25`. |

One interaction the reports split across three files: the tick-end ordering in `src/game/game.ts:146-160` is the root of arch F1 (DEV throw when the player dies inside the AI loop), logic F1 (death on the descent turn is lost) and ui F1 (autosave serializes a dead player before `handlePlayerDeath`). They need one fix and one test, not three.

## 2. Decisions (approved by the user)

1. **Direction (review 5), all adopted:** (a) the living-dungeon identity (design F4); (b) "each new system lands with the minimum content that makes it judgeable in a real run, then gets a written keep / rework / cut verdict from a playtest" replaces "systems first, content second" in `AGENTS.md` (design F2); (c) a placeholder run end is the first M1 slice (design F1); (d) milestones M0 to M4 become `docs/roadmap.md` (design F10); (e) engine work is pull-only from game needs, and the engine's 20-games ladder pauses until M1 is done (design F3).
2. **Worktrees:** the ban in `AGENTS.md` is dropped (the global workflow already says "only when asked").
3. **Line endings:** `.gitattributes` with `* text=auto eol=lf` and `core.autocrlf=false`, in its own commit. In the engine repo too, but from an engine session (the engine's `AGENTS.md` forbids edits from other repos); add a line to the engine's backlog request list in the final report instead.
4. **ESLint:** align with the create-corniflex template (`resolver-next` + `createTypeScriptImportResolver()`, `partitionByComment`, `engines`); delete `.markdownlint.json` / `.markdownlintignore`. Own commit, since the sort rules may reorder code.
5. **Formulas:** ranged damage uses DEX (code changes, Phase B); `armorPenPercent` is a fraction (docs change, Phase A).
6. **Gold:** kept until shops exist.
7. **Open plans:** keep `auto-explore.md` and `keybinding-system.md`; `game-test-harness.md` is absorbed by the Phase B plan `turn-pipeline-fixes.md`; `early-game-overgear.md` is parked (moved to `docs/research/`) until the M1 den/encounter slice decides between the power budget and authored encounter templates.

## 3. Order of work

**Phase A: docs and organisation.** No game code. Each step below is one commit when the user asks for commits; the reports stay on disk until A12 because A2 to A7 read them. Doc style for everything written: present tense, no history prose ("previously", "now"), no stamps or frontmatter, link source files instead of copying type shapes.

- [x] **A1 Hygiene.** `.gitignore` adds `.obsidian/`, `.playwright-mcp/`, `.VSCodeCounter/`. `.vscode/settings.json` drops the `chat.tools.terminal.autoApprove` key (docs F12). The four engine checkouts in `.github/workflows/ci.yml` and `deploy.yml` get `ref: <sha>`, the engine commit the game builds against today (`git -C ../Entity-Cornponent-System-Engine rev-parse HEAD`, after confirming `npm test` and `npm run build` pass against it); `deploy.yml` runs `npm run lint` and `npm test` before the build (docs F11). Verify: `npm run lint` exits 0 with only the `DevPowerBreakdown.tsx:46` warning; `git status` no longer lists `.obsidian/`.
- [x] **A2 Decisions.** A Sonnet sub-agent reads the candidate sources and proposes entries that pass the `docs/decisions.md` test (a reader of the code would ask "why this way and not X?" and the answer is not in the code or `AGENTS.md`). Sources: the game plans in `docs/plans/done/` with a decisions section (list in review-docs F3), `docs/gamedesign/combat/decisions.md`, `docs/technical/systems.md:81-103` (input-gated turns), `docs/technical/rendering.md:166-197` (UI layer strategy), `docs/plans/tile-terrain-evolution.md` (grid terrain plus feature entities), review-architecture "Leads checked" (typed `World` fields over `getStore`), and decisions 1e and 5 above. Expect under 15 entries; write `docs/decisions.md`.
- [x] **A3 Backlog.** Rewrite `docs/backlog.md` from section 5 below, plus the open ideas from `docs/roadmap/IDEA-BOX.md` sorted by review-design's "Idea box triage" (Core, Try early, Later become one line each with a milestone tag; the "Drop or park" bucket and done rows are not carried). Also any open item A2's sub-agent finds in `docs/plans/done/`. One line per entry, `file:line` where it points at code.
- [x] **A4 Roadmap.** Write `docs/roadmap.md` from review-design F10 (M0 to M4, each with its "done when"), with M0 = Phase B below plus "100 simulated descents to floor 8 produce no entity merge or crash" (the over-gearing criterion is dropped: that plan is parked). M1 lists the slices of review-design F9 in order, preceded by Phase C1 (deterministic seeding), with the playtest protocol (3 to 5 runs per slice, three lines of notes per run, stored in the repo).
- [x] **A5 AGENTS.md.** Rewrite per review-docs F8's outline, with decisions 1b, 1e and 2, the engine pin rule ("when porting to a new engine commit, bump the `ref:` in CI and deploy"), and a docs map (folders and fixed-role files, one line each). Re-verify every invariant moved from `docs/agent/README.md:91-151` against the code. Then delete `docs/agent/README.md`, moving its sprite/chromakey/tint paragraphs (`:109-152`) into `docs/technical/rendering.md` and the power-overlay notes into `docs/gamedesign/power-budget.md`.
- [x] **A6 Delete the leftovers.** `docs/plans/done/`, `docs/archived/`, `docs/gamedesign/research/archived/`, `docs/INDEX.md`, `docs/plans/map-generation-overview.md`, `docs/plans/tile-terrain-evolution.md`, `docs/roadmap/IDEA-BOX.md` (after A2 to A4 salvaged them). Move `docs/gamedesign/research/{ai-behaviors,encounter-locality}.md` and `docs/plans/early-game-overgear.md` to `docs/research/` (fix `ai-behaviors.md:14`: AI uses A* via `findMapPath`, `src/systems/ai.ts:114`). Fix `docs/plans/keybinding-system.md:32,36` (`engine.ts` → `src/game/game.ts`). `docs/plans/game-test-harness.md` stays until Phase B's plan absorbs it.
- [x] **A7 Topic docs.** Apply review-docs' "Layout verdicts" table, rewriting from the code rather than patching: `docs/gamedesign/combat.md` (from `combat/*`; state `armorPenPercent` as a fraction, regen constants `0.015` per `src/config/constants.ts:36-37`), `docs/gamedesign/items.md` (enchantment + material), `docs/gamedesign/power-budget.md` (the shipped per-encounter parity model, absorbing the tuning table from `population.md`), `docs/technical/architecture.md` (absorbs `world.md` and `systems.md`: stores from `src/game/world.ts`, `TickRunner` + `transitionQueue`, turn order with Regen and CameraFollow), `docs/technical/map-generation.md` (research architecture + pipeline + `population.md`, no `registerPopulator`), `docs/technical/auto-path.md` (from `pathfinding.md`), `docs/technical/save-load.md` trimmed, `docs/technical/rendering.md` fixed, `docs/technical/sprite-pack-authoring.md` (moved from `guides/`). Delete `codebase.md`, `tech-stack.md`, `features.md`, `research/map-generation.md`, `research/ranged-combat.md` (their open items are in A3). Engine links point to the engine README or the sibling checkout, not moved GitHub paths.
- [x] **A8 README.** Controls generated from `src/ui/input.ts` and `src/ui/panel-keys.ts` (plus `f`, F5, F6, F7, dev `b`), two save slots per character, a 10-line feature list, the engine sibling setup (keep), and a credits table (asset, author, licence, source, where used) for every atlas in `public/sprite-pack.json` and every source in `docs/CREDITS.md`, each licence checked at its source. Delete `docs/CREDITS.md`.
- [x] **A9 Link check.** A vitest that fails on broken relative links in `README.md`, `AGENTS.md` and `docs/**/*.md`, modelled on the engine's `scripts/docs.test.ts`; widen `vitest.config.ts` `include` if the test lives outside `src/`. Verify it fails on a deliberately broken link, then passes.
- [x] **A10 Line endings** (decision 3). Add `.gitattributes`, set `core.autocrlf=false`, `git add --renormalize .`; the commit must contain only line-ending changes. Note the engine counterpart for the final report.
- [ ] **A11 ESLint and dependencies** (decision 4, docs F14, F15). Align `eslint.config.ts` with `S:/Dev/Web/Packages/create-corniflex/template/eslint.config.ts` (keep the Preact overrides, `sort-classes`, `sort-exports`), add `engines` to `package.json`, delete the markdownlint files, run `npm run lint:fix` and review the diff. Then, separately, `npm update` and `npm audit fix` (no majors). Verify lint, `npm test` and `npm run build` after each.
- [ ] **A12 Close.** Run lint, tests and build; peer review (Sonnet, fresh context, read-only) of the docs against this checklist; delete `docs/plans/reviews.md`, the five `docs/plans/review-*.md` and this file in the last commit, naming their paths in the message.

**Phase B: M0 "Resume", correctness.** Each fix starts with a failing regression test.

1. Plan `turn-pipeline-fixes` (absorbs and replaces `docs/plans/game-test-harness.md`): a `runTestTurn` helper on the real `Scheduler` + `TickRunner`, then the tick-end ordering fix (section 1), descent id collision for player and items, rejected actions cost no turn, FOV before AI, generation into a local world with rollback.
2. Combat and stat correctness (backlog, one session): effective max HP for heals and level-up, ranged falloff and one accuracy function shared with the tooltip, throws use effective attributes, throws never land in walls, ranged damage uses DEX (decision 5).
3. Persistence and UI correctness (backlog, one or two sessions): dead-player autosave, async errors surfaced, Menu button pauses, modifier keys, stuck click flags, inspect panels closed on floor change, canvas and minimap sizing.

**Phase C: groundwork that M1 pulls.**

1. Plan `deterministic-seeding`: per-floor seeds from `worldSeed`, one run RNG stream through the contexts, `rng` passed to `equipEnemy`/`generateItem`, local mulberry32 copies replaced by the engine's (arch F8, logic F6). Prerequisite for the simulation harness and bug reproduction.
2. Then M1's slices from `docs/roadmap.md`, one plan each, in review 5's F9 order: run shape (win state), monster perception, factions, personalities, tools. Perception absorbs arch F2, F10 and F14.

**Refactors are pulled, not scheduled.** `Game` split (arch F4), single damage/effect pipeline (arch F5, F7), events-only messages (arch F6), scheduler phases (arch F12), renderer memory (arch F13) go to the backlog, each tagged with the feature that should trigger it.

**Existing plans:** see decision 7. When `auto-explore.md` starts, extract `AutoPathController` from `Game` first (arch F4); when `keybinding-system.md` starts, consider the engine's `createEventInput` (arch F15).

## 4. Plans to write

| Plan | When | Why a plan and not a backlog line |
| --- | --- | --- |
| this file | Phase A | its section 3 checklist |
| `turn-pipeline-fixes.md` | Phase B | four interacting bugs in one code path plus a new test harness |
| `deterministic-seeding.md` | Phase C | crosses generation, population, mechanics and save |
| M1 slice plans | Phase C, one at a time | written when each slice starts, not now |

## 5. Backlog entries (input for A3)

One line each, replacing the current two (bug 1 widened to items). Tags: `[M0]` fix before M1, `[pull: X]` do when feature X starts.

### Bugs

- [M0] The tick applies the queued floor transition and fires autosaves before checking player death, so a player killed on the descent turn arrives alive on the next floor (no `dead` tag carried), autosave can store a dead player, and in DEV a death inside the AI loop throws on the engine's structural-change guard and skips `handlePlayerDeath`. `src/game/game.ts:146-160`, `:250-262`, `src/systems/ai.ts:172`, `src/game/world.ts:153-157`
- [M0] Descending a floor merges carried entities into populated ones: the new world is populated before `transferPlayer` claims the player, inventory and equipment ids, and the engine's `claim` is a no-op on a live same-generation index. Transfer or reserve before population; assert every transferred id was free. `src/game/game.ts:422-433`, `src/game/world.ts:132-151`
- [M0] Dev teleport writes the position in place instead of `world.move`, leaving the spatial index stale. `src/game/devtools.ts:280-281`
- [M0] Rejected actions (wall bump, `>` off stairs, invalid throw) still run AI and regen and advance the turn and clock. `src/systems/player-action.ts:49-58`, `src/game/game.ts:133-139`
- [M0] AI decides from the previous tick's FOV, so monsters lose a turn when the player walks into view; FOV must not write `VisionDef` undeclared. `src/systems/ai.ts:39-44`, `src/systems/fov.ts:66-69`
- [M0] A failed floor generation leaves an empty world with `dungeonLevel` already incremented; generate into a local world and swap on success. `src/game/game.ts:196-199`, `:416-445`
- [M0] Potions and level-up cap HP at base `fighter.maxHp`, so with CON gear a potion lowers HP ("healing -6 HP"); use effective maxima. `src/systems/action-executor.ts:323`, `:605`, `src/mechanics/progression.ts:228`
- [M0] Ranged falloff never reaches the hit roll, and the targeting tooltip shows the throw formula instead of the resolver's. `src/systems/action-executor.ts:719-728`, `src/mechanics/combat.ts:167,231`, `src/mechanics/ranged.ts:18-30`
- [M0] Ranged damage adds STR; the design says DEX. `src/mechanics/combat.ts:240`, `docs/gamedesign/combat/combat-formulas.md:105-107`
- [M0] Throws use base STR/DEX (overlay uses effective) and an accurate throw at a wall puts the item inside the wall. `src/systems/action-executor.ts:461-462`, `:621-623`, `src/ui/targeting.ts:31-62`
- [M0] `MIN_DAMAGE` is unused and the design has no damage floor; delete it (the `armorPenPercent` doc fix is done in A7). `src/config/constants.ts:16`
- [M0] Save, load and delete errors are swallowed by `void` promises; screens never show them and Save looks successful on quota errors. `src/game/game.ts:461`, `:465`, `:473-476`
- [M0] The "Menu" launcher opens the pause menu without pausing; keys and timers keep running. `src/ui/panels/PanelLauncher.tsx:23`, `src/game/game.ts:541-560`
- [M0] Key handlers ignore Ctrl/Meta/Alt (Ctrl+F enters targeting, Ctrl+C toggles a panel); bare Shift cancels auto-path. `src/game/game.ts:563-624`, `src/ui/panel-keys.ts:19-30`
- [M0] `justDropped` / `justDismissedMenu` are cleared only by a canvas click, so the next map click after a drag-drop is swallowed. `src/main.tsx:33-48`, `:146-155`
- [M0] Floor change keeps inspect panels open on ids that now name other entities; inspect data is a snapshot that never refreshes. `src/game/game.ts:196-225`, `:349-371`
- [M0] Main canvas viewport is computed once and CSS-stretched, so a resize distorts tiles. `src/rendering/base-renderer.ts:47-51`, `src/style.css:22-25`
- [M0] Minimap buffer stays 300×150 (the `|| 200` fallback never fires) and is stretched to the panel. `src/game/game.ts:835`, `:978`, `src/rendering/minimap-renderer.ts:138-150`
- `MapTooltip` and the hover highlight go stale when the camera scrolls under an idle mouse. `src/ui/components/MapTooltip.tsx:76-82`, `src/main.tsx:79-86`
- Lava `onEnter`/`onTurn` damage and the other `TileDef` hooks (`opensTo`, `revealTo`, `digTo`) have no reader; closed doors cannot be opened. `src/types/tile-registry.ts:13-27`, `src/content/tiles.ts:58-59`
- Minor UI: `FloatingPanel` drag data never cleared (no `pointercancel`) `src/ui/components/FloatingPanel.tsx:114-126`; context-menu groups open on hover only `src/ui/components/ContextMenu.tsx:51-55`; inventory tooltip sticks when its slot unmounts `src/ui/panels/InventoryPanel.tsx:37-56`; "— Turn0 —" missing space `src/ui/panels/MessageLogPanel.tsx:70-80`; log search sees 50 of 200 messages `src/ui/ui-sync-listener.ts:204`; `contextMenu`, `hoveredItemTooltip`, `targetingState`, `powerBudget` not reset on load/new game `src/game/game.ts:693-699`.
- Minor persistence: `blob.session` applied unvalidated `src/persistence/settings.ts:41-46`; `MANUAL_SAVE_SLOT` duplicated and `createMetadata` defaults to `'adventure'` `src/persistence/save-slots.ts:13,53,189`; every kill and pickup triggers a full autosave `src/game/game.ts:251,261`; `beforeunload` save is fire-and-forget `src/game/game.ts:80-86`.

### UI rules (colorblind, tooltips)

- Minimap shows player, enemies and items as color-only 1-cell squares, and water, lava, open doors and stairs share the stairs color; use shapes and tile categories from the tile def. `src/rendering/minimap-renderer.ts:12-23`, `:129-136`
- ~20 `title=` tooltips (hover only); replace with a hover/focus/tap tooltip component, drop the one repeating a visible label. `src/ui/components/FloatingPanel.tsx:265-271`, `src/ui/panels/PanelLauncher.tsx:42`, `src/ui/panels/MessageLogPanel.tsx:61-194`, `src/ui/screens/LoadScreen.tsx:115`, `src/ui/screens/CharacterCreation.tsx:240`, dev panels

### Tech debt (pulled by a feature)

- [pull: auto-explore] Split `Game` (1261 lines): extract `AutoPathController`, `AutoSaveController`, one `enterWorld`/`resetRun` path for new game, test room, load and descend, then a `UiPresenter`; `Game.state` the only state. `src/game/game.ts`
- [pull: status effects / item behaviours] One `applyDamage` and one `applyItemEffect` for melee, throw, ranged and drink (god mode as a dev modifier), an effect registry used by executor, tooltip and encyclopedia, one `buildItemView`; rename `Fighter` base fields (`baseMaxHp`, `baseAttributes`). `src/mechanics/combat.ts:306-386`, `src/systems/action-executor.ts:318-329`, `:516-617`, `:718-783`, `src/ui/ui-sync-listener.ts:42-67`, `:144-168`
- [pull: enemy item pickup] Mechanics emit events only; one listener formats actor-aware, visibility-aware text; removes duplicate potion/descend lines and "burdened" before "Picked up". Move `MessageLog` out of `ui/`. `src/systems/action-executor.ts`, `src/game/combat-log-listener.ts:191-204`
- [pull: monster perception] AI has no perception of its own (reads the player's `Vision`) and one possible target; behaviours are a closed switch with unused `allowedActions`, `turnsRemaining`, `'confused'`. `src/systems/ai.ts:20-60`, `src/components/ai.ts:13-47`
- [pull: doors / destructible terrain] Drop `vision.dirty` (never raised); invalidate FOV via engine change detection or a map revision. `src/components/vision.ts:18`, `src/systems/fov.ts:44`
- [pull: speed system] Replace the one-input-one-round turn model with an energy queue; `advanceTurn`/`allControlledEntitiesActed` are unused. `src/game/game.ts:187-194`
- [pull: multi-floor navigation] Decide `FloorStore` (depth → world + map) and an N-floor save format. `src/game/game.ts:416-445`, `src/persistence/save-load.ts:69-79`
- Presentation passes are run by hand outside the scheduler in several drifting sequences; use scheduler phases and make the minimap a system. `src/game/game.ts:724-729`, `:816-821`, `:880`, `:988`
- Renderer imports UI signals and owns the "remembered tile" rule, drawing remembered entities from live state (leaks out-of-sight changes); store last-seen glyphs in `Vision`. `src/rendering/base-renderer.ts:7-8`, `:74-94`, `src/rendering/tile-renderer.ts:185-195`
- Camera stores tile counts in pixel fields, hand-computes its rect and has no limits (pan past the map). `src/rendering/base-renderer.ts:87-94`, `src/game/game.ts:776-788`
- `SavedWorldData` is a stale hand copy (`nextId`, missing `visions`, `cameras`, `cameraTag`) hidden by a double cast; the test fixture mirrors it. `src/persistence/save-load.ts:14-32`, `src/game/game.ts:495`, `src/persistence/save-load.test.ts:12`
- Layering: `mechanics/combat` imports the entity factory, `persistence/settings` imports UI modules, `save-slots` types against `Game`. `src/mechanics/combat.ts:26`, `src/persistence/settings.ts:5-6`, `src/persistence/save-slots.ts:3`
- `validateGrid` BFS uses `queue.shift()` (quadratic). `src/map/generation/validation.ts:56-73`

### Tests

- No `.tsx` test or coverage: vitest includes only `src/**/*.test.ts` in node. `vitest.config.ts:12,16`
- Weak tests: `permadeath.test.ts:74`, `storage-provider.test.ts:61-81`, `tile-renderer.test.ts:11`, `HudStrip.test.ts:8-20` (walks vnodes); `minimap-renderer.test.ts:109` pins the visible-only entity rule.
- `EntityBuilder` lacks `equip()` / `carry()`; `TurnContext` forces tests to fake a renderer and log. `src/test/helpers.ts`, `src/types/system.ts:23-38`
- Population: `default_monsters` regression snapshot, `default_loot` density calibration, `runTheme` population integration, §5.2 power-cap regression. (salvaged from `plans/done/layer5-population-fixes.md:420-438`)

### Ideas and open design (salvaged)

- Class power is not modelled in spawn `P` (`pBaseRaceClass` ignores the class). `src/map/generation/population/monster-spawning.ts:74,92`
- Quicksave/quickload keybinds. (salvaged from `plans/done/save-load-system.md:273-275`)
- "Items at feet" panel. (salvaged from `research/archived/tile-stacking-indicators.md:263`)
- Map generation: vault/boss DSL, theme blends, wandering/respawn populators, theme-conditional loot weights, carve-back connectors, multi-region maps; WFC, BSP, drunkard's walk. (salvaged from `plans/map-generation-overview.md:243-258`, `research/map-generation.md`)
- Tile-feature entities (traps, doors, chests, shrines) with a single `interact` action; closed doors as blocker entities. (salvaged from `plans/tile-terrain-evolution.md:45-58`, `:221-271`)
- Ranged V2: ammo and quiver, enemy ranged AI, reach weapons. (salvaged from `research/ranged-combat.md`)
- The IDEA-BOX rows, triaged per review 5 (Phase A step 4).

### Tooling

- Line endings: `.gitattributes` + `core.autocrlf=false` in both repos (decision 3).
- ESLint vs create-corniflex template: `resolver-next`, `partitionByComment`, `engines`; markdownlint wired or deleted (decision 4).
- Dependencies: `npm update` + `npm audit fix`; majors (TypeScript 7, Preact 11, Vitest 5) in a deliberate session; consider a weekly Dependabot entry.
- `react/no-array-index-key` warning. `src/ui/components/DevPowerBreakdown.tsx:46`

### Release prerequisites

- Asset credits: author, licence, source and use for each atlas (Kenney and Project Utumno are uncredited). `docs/CREDITS.md`, `public/sprite-pack.json:5-15`
- `crypto.randomUUID` needs a secure context; plain-HTTP LAN hosting breaks saves. `src/persistence/character-registry.ts:40`
