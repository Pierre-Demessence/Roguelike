# Backlog

Everything not done. One line per entry, with a `file:line` pointer where it points at code. Tags: `[M0]` fix before M1, `[M1]` to `[M4]` milestone of [roadmap.md](roadmap.md), `[pull: X]` do when feature X starts, `[later]` when a concrete need appears.

## Bugs

- [M0] The tick applies the queued floor transition and fires autosaves before checking player death, so a player killed on the descent turn arrives alive on the next floor (no `dead` tag carried), autosave can store a dead player, and in DEV a death inside the AI loop throws on the engine's structural-change guard and skips `handlePlayerDeath`. `src/game/game.ts:146-160`, `:250-262`, `src/systems/ai.ts:172`, `src/game/world.ts:153-157`
- [M0] In permadeath, an in-flight autosave can land after `deleteCharacterRecord`, recreating an unloadable ghost character; `handlePlayerDeath` awaits the in-flight save first. `src/game/game.ts:636-642`
- [M0] Descending a floor merges carried entities into populated ones: the new world is populated before `transferPlayer` claims the player, inventory and equipment ids, and the engine's `claim` is a no-op on a live same-generation index. Transfer or reserve before population; assert every transferred id was free. `src/game/game.ts:422-433`, `src/game/world.ts:132-151`
- [M0] Dev teleport writes the position in place instead of `world.move`, leaving the spatial index stale. `src/game/devtools.ts:280-281`
- [M0] Rejected actions (wall bump, `>` off stairs, invalid throw) still run AI and regen and advance the turn and clock. `src/systems/player-action.ts:49-58`, `src/game/game.ts:133-139`
- [M0] AI decides from the previous tick's FOV, so monsters lose a turn when the player walks into view; FOV must not write `VisionDef` undeclared. `src/systems/ai.ts:39-44`, `src/systems/fov.ts:66-69`
- [M0] A failed floor generation leaves an empty world with `dungeonLevel` already incremented; generate into a local world and swap on success. `src/game/game.ts:196-199`, `:416-445`
- [M0] Potions and level-up cap HP at base `fighter.maxHp`, so with CON gear a potion lowers HP ("healing -6 HP"); use effective maxima. `src/systems/action-executor.ts:323`, `:605`, `src/mechanics/progression.ts:228`
- [M0] Ranged falloff never reaches the hit roll, and the targeting tooltip shows the throw formula instead of the resolver's. `src/systems/action-executor.ts:719-728`, `src/mechanics/combat.ts:167,231`, `src/mechanics/ranged.ts:18-30`
- [M0] Ranged damage adds STR; the design says DEX. `src/mechanics/combat.ts:240`
- [M0] Throws use base STR/DEX (overlay uses effective) and an accurate throw at a wall puts the item inside the wall. `src/systems/action-executor.ts:461-462`, `:621-623`, `src/ui/targeting.ts:31-62`
- [M0] `MIN_DAMAGE` is unused and the design has no damage floor; delete it. `src/config/constants.ts:16`
- [M0] Save, load and delete errors are swallowed by `void` promises; screens never show them and Save looks successful on quota errors. `src/game/game.ts:461`, `:465`, `:473-476`
- [M0] The "Menu" launcher opens the pause menu without pausing; keys and timers keep running. `src/ui/panels/PanelLauncher.tsx:23`, `src/game/game.ts:541-560`
- [M0] Key handlers ignore Ctrl/Meta/Alt (Ctrl+F enters targeting, Ctrl+C toggles a panel); bare Shift cancels auto-path. `src/game/game.ts:563-624`, `src/ui/panel-keys.ts:19-30`
- [M0] `justDropped` / `justDismissedMenu` are cleared only by a canvas click, so the next map click after a drag-drop is swallowed. `src/main.tsx:33-48`, `:146-155`
- [M0] Floor change keeps inspect panels open on ids that now name other entities; inspect data is a snapshot that never refreshes. `src/game/game.ts:196-225`, `:349-371`
- [M0] Main canvas viewport is computed once and CSS-stretched, so a resize distorts tiles. `src/rendering/base-renderer.ts:47-51`, `src/style.css:22-25`
- [M0] Minimap buffer stays 300×150 (the `|| 200` fallback never fires) and is stretched to the panel. `src/game/game.ts:835`, `:978`, `src/rendering/minimap-renderer.ts:138-150`
- `MapTooltip` and the hover highlight go stale when the camera scrolls under an idle mouse. `src/ui/components/MapTooltip.tsx:76-82`, `src/main.tsx:79-86`
- `armorPenPercent` has power weight 0.05 per point, which looks calibrated for a 0..100 value; as a fraction a full 1.0 prices at 0.05 P. `src/mechanics/power/weights.ts`
- Content gating is almost unused (only the Club sets `minD`/`maxD`), and gating compares against the floor number, not `D(floor)`. This is the cause of floor-1 over-gearing. `src/mechanics/power/range-gating.ts:66`, [research/early-game-overgear.md](research/early-game-overgear.md)
- `public/sprite-pack.schema.json` describes `blob47-partial-rotate` as "38 of 47 masks"; the code produces 28 from the nine base roles. `public/sprite-pack.schema.json`
- A weighted `TileBinding` always resolves to its first entry: `pickWeighted` reads `visualSeed` from a `RoleCell`, which never carries one. `src/map/generation/theme.ts:173-185`
- `isAvailable` treats `themes: []` as "no theme allowed"; the `SpawnTemplate` comment says an empty array means theme-agnostic. `src/mechanics/power/range-gating.ts:71`, `src/map/generation/population/types.ts:34`
- Theme fields `ambient`, `milestone`, `ConfiguredStep.weight`, `RoleCell.tags` and `RoleCell.decoration` have no reader outside tests. `src/map/generation/theme.ts`, `src/map/generation/roles.ts`
- Lava `onEnter`/`onTurn` damage and the other `TileDef` hooks (`opensTo`, `revealTo`, `digTo`) have no reader; closed doors cannot be opened. `src/types/tile-registry.ts:13-27`, `src/content/tiles.ts:58-59`
- Minor UI: `FloatingPanel` drag data never cleared (no `pointercancel`) `src/ui/components/FloatingPanel.tsx:114-126`; context-menu groups open on hover only `src/ui/components/ContextMenu.tsx:51-55`; inventory tooltip sticks when its slot unmounts `src/ui/panels/InventoryPanel.tsx:37-56`; "— Turn0 —" missing space `src/ui/panels/MessageLogPanel.tsx:70-80`; log search sees 50 of 200 messages `src/ui/ui-sync-listener.ts:204`; `contextMenu`, `hoveredItemTooltip`, `targetingState`, `powerBudget` not reset on load/new game `src/game/game.ts:693-699`.
- Stale comment: test-room FOV says `floor((per - 10) / 2)`, the code is `per - 10`. `src/game/game.ts:1111`
- Minor persistence: `blob.session` applied unvalidated `src/persistence/settings.ts:41-46`; `MANUAL_SAVE_SLOT` duplicated and `createMetadata` defaults to `'adventure'` `src/persistence/save-slots.ts:13,53,189`; every kill and pickup triggers a full autosave `src/game/game.ts:251,261`; `beforeunload` save is fire-and-forget `src/game/game.ts:80-86`.

## UI rules (colorblind, tooltips)

- Minimap shows player, enemies and items as color-only 1-cell squares, and water, lava, open doors and stairs share the stairs color; use shapes and tile categories from the tile def. `src/rendering/minimap-renderer.ts:12-23`, `:129-136`
- ~20 `title=` tooltips (hover only); replace with a hover/focus/tap tooltip component, drop the one repeating a visible label. `src/ui/components/FloatingPanel.tsx:265-271`, `src/ui/panels/PanelLauncher.tsx:42`, `src/ui/panels/MessageLogPanel.tsx:61-194`, `src/ui/screens/LoadScreen.tsx:115`, `src/ui/screens/CharacterCreation.tsx:240`, dev panels

## Tech debt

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
- Stale doc references in `src/` comments: `power-budget.md` §3.2 and §5.2 no longer exist and `equip-enemy.ts:30` should cite §4.3 (`equip-enemy.ts`, `p.ts`); deleted docs cited at `encounter-tuning.ts:5` (`gamedesign/research/encounter-power-budget.md`), `equip-enemy.ts:31` and `range-gating.ts:16` (`plans/power-budget-system.md`), `DevToolsPanel.tsx:25` (`plans/cheat-console.md`), `PowerBudgetPanel.tsx:49` and `store.ts:238` (`agent/README.md`).
- Key handling is split across three `keydown` listeners plus `KEY_MAP` (`src/game/game.ts:169`, `:590-609`, `src/ui/panel-keys.ts:37`, `src/ui/components/ContextMenu.tsx:175`); the keybinding plan consolidates it, consider the engine's `createEventInput`. [pull: keybinding-system]
- Keyboard has no diagonal moves; diagonals are mouse-only. `src/input.ts:3-12`
- `DEFAULT_PANELS` positions are computed from `window` size at module load. `src/ui/panel-manager.ts`
- `Game` constructor adds an anonymous window `keydown`, `beforeunload` and an interval that are never removed. `src/game/game.ts:169-171`
- `reorderInventory` logic is duplicated. `src/systems/player-action.ts:9-20`, `src/game/game.ts:1135-1143`
- `Game.theme` is assigned in `loadFromState` and never read. `src/game/game.ts:687`
- Autotile neighbour lookup reads unexplored tiles; the `+N` stack badge counts entities that may not draw. `src/rendering/tile-renderer.ts:112-118`, `src/rendering/base-renderer.ts:228-229`
- `Game` has no tests, and no save-load round trip runs on a real `World`.
- `validateGrid` BFS uses `queue.shift()` (quadratic). `src/map/generation/validation.ts:56-73`

## Tests

- No `.tsx` test or coverage: vitest includes only `src/**/*.test.ts` in node. `vitest.config.ts:12,16`
- Weak tests: `permadeath.test.ts:74`, `storage-provider.test.ts:61-81`, `tile-renderer.test.ts:11`, `HudStrip.test.ts:8-20` (walks vnodes); `minimap-renderer.test.ts:109` pins the visible-only entity rule.
- `EntityBuilder` lacks `equip()` / `carry()`; `TurnContext` forces tests to fake a renderer and log. `src/test/helpers.ts`, `src/types/system.ts:23-38`
- Character creation has only `buildEquipmentPreview` tests; none for the creation options producing correct stats. `src/ui/screens/CharacterCreation.test.ts`
- Population: `default_monsters` regression snapshot, `default_loot` density calibration, `runTheme` population integration, §5.2 power-cap regression.

## Tooling

- Engine repo line endings: `.gitattributes` (`* text=auto eol=lf`) + `core.autocrlf=false`, requested from an engine session.
- `npm audit`: 4 low findings remain (katex via `@antfu/eslint-config` > `@eslint/markdown`, dev-only and unused since `markdown: false`); the only fix is a breaking downgrade of the ESLint config.
- Dependency majors (TypeScript 7, Preact 11, Vitest 5) in a deliberate session; consider a weekly Dependabot entry.
- `react/no-array-index-key` warning. `src/ui/components/DevPowerBreakdown.tsx:46`

## Release prerequisites

- `crypto.randomUUID` needs a secure context; plain-HTTP LAN hosting breaks saves. `src/persistence/character-registry.ts:40`

## Ideas

Core to the identity (living dungeon):

- [M1] Monster perception: sight from the monster's own position, hearing, alert states and memory (design material in [research/ai-behaviors.md](research/ai-behaviors.md)).
- [M1] Personality profiles: looter, coward, territorial, pack, relentless.
- [M1] Faction system: hostility matrix so rival factions fight each other.
- [M1] Group / pack spawning as dens: a group, a home, a faction and a stash; fixes encounter locality ([research/encounter-locality.md](research/encounter-locality.md)).
- [M1] Stealth / sneak attack, built on perception.
- [M1] Monster codex / bestiary that fills in from behaviours the player has witnessed.
- [M1] Enemy item pickup. Enemies may exceed the power-budget cap by picking up loot; that is accepted as emergent difficulty.
- [M1] Enemy inventory and equipping, so monsters wear the player's loot.
- [M1] Death echoes: the dead character's gear worn by the monster that killed it.
- [M1] Playtest tooling: a headless simulation bot with a short run report, a capture hotkey (seed, floor, turn, note, snapshot), and a spectator mode (player invisible, fast-forward, headless floor run).
- [M1] Deterministic seeding: generation draws `Math.random()` (`src/map/game-map.ts:196`) so the saved `worldSeed` reproduces nothing. Per-floor seeds from `worldSeed`, one run RNG stream through the contexts, `rng` passed to `equipEnemy`/`generateItem`, local mulberry32 copies replaced by the engine's. Prerequisite for the simulation harness and bug reproduction.

Try early (M1, M2):

- [M1] Boss encounters: a guarded goal as the placeholder run end; the real goal is designed in M2.
- [M1] Speed: energy-based speed per actor (fast bat, slow ogre). Park physical, dodgeable projectiles.
- [M1] Shield bash / knockback.
- [M1] Teleport / blink, the escape and disappear-from-sight consumable.
- [M1] Environmental hazards: wire lava first, then acid, fire traps, gas vents, crumbling floors.
- [M1] Minimal role roster: goblin archer (ranged), giant spider (control), stone golem (slow tank), spellcaster.
- [M2] Status effects; fear, charm, blind and sleep act on AI and perception.
- [M2] Darkness mechanic: light changes who sees whom.
- [M2] Combat event chain hooks: on-hit, on-crit, on-kill hooks that unlock behaviour-changing items and enchantment procs.
- [M2] Magic system (thin): one school for the caster class; spell ranged attacks and scrolls come later.
- [M2] Special rooms / vaults; the prefab stamp stub exists.
- [M2] Unidentified potions and scrolls, once there are about 8 consumable kinds.
- [M2] Item comparison on hover.
- [M2] Experience bar, only if character XP survives the progression decision.
- [M2] Keybind reference panel ([plans/keybinding-system.md](plans/keybinding-system.md)).
- [M2] High score tracking, from a run summary and a morgue file.
- [M2] Mana potions, only with magic.

Later:

- [M2] Skill system, only if the progression decision chooses it.
- [M2] Money and shops, merchant NPC, or remove gold (decision at M2).
- [M2] Status effect icons, with status effects.
- [M3] Unique / legendary items.
- [M3] Unique / named enemies.
- [M3] Cursed items, after identification and status effects exist.
- [M3] Multi-hit weapons.
- [M3] Area-of-effect attacks, with magic and bombs.
- [M3] Berserk mode, immobilising effects.
- [M3] Fortitude saves, folded into CON and WIL resist when status effects land.
- [M3] Inventory capacity, if hoarding appears.
- [M3] Loot tables by enemy, for specific monsters only.
- [M3] Treasure chests.
- [M3] Necromancer, dragon hatchling, wraith (need summons, breath area attacks, wall-phasing).
- [M3] Pet / summon system.
- [M3] Class equipment restrictions: allow-lists fed into `equipEnemy`'s `allowedSlots` and item-gen category filtering.
- [M3] Dungeon themes / biomes beyond the two that exist.
- [M3] Procedural generation variety: BSP, drunkard's walk and WFC alongside cellular automata.
- [M3] Destructible terrain.
- [M3] Tutorial / onboarding.
- [M3] Graphic pack selector.
- [M3] Dungeon seeds (player-facing), screenshot and share, player profiles.
- [M3] Difficulty modifiers.
- [M3] Colorblind modes, high contrast, font size, input remapping (colour-independent cues apply from day one).
- [M4] Lore system.
- [M4] Floating damage numbers, screen shake, smooth transitions, particles.
- [M4] Fullscreen toggle, responsive layout.
- [M4] Achievements.
- [post-launch] Daily challenge, run replay.
- [pull: multi-floor navigation] Multi-floor navigation (going back up) and room spawn tracking; revisit only after the progression decision (grind risk).
- [later] Event replay, system profiler, entity inspector GUI.
- [pull: monster perception] Inspect panel: click-to-examine cursor mode and AI state (alert state) display; examine is reachable only through the context menu. `src/game/game.ts:349`
- Minimap V2: wheel zoom, drag pan, centre on player, click to navigate. `src/ui/panels/MinimapPanel.tsx`, `src/rendering/minimap-renderer.ts`
- Inspect panels have no cap, so many open ones pile up; auto-close the oldest. `src/ui/panel-manager.ts`
- DevTools: hotkey, search / filter, spawn with modifiers, batch spawn. `src/ui/panel-keys.ts:6-13`, `src/ui/panels/PanelLauncher.tsx:22`
- [M3] Feed `localDepth` into theme parameter evaluation; branch schedules. `src/map/generation/floor-schedule.ts`
- Class power is not modelled in spawn `P` (`pBaseRaceClass` ignores the class). `src/map/generation/population/monster-spawning.ts:74,92`
- Quicksave / quickload keybinds.
- "Items at feet" panel.
- Map generation: vault / boss DSL, theme blends, wandering and respawn populators, theme-conditional loot weights, carve-back connectors, multi-region maps.
- Tile-feature entities (traps, doors, chests, shrines) with a single `interact` action; closed doors as blocker entities.
- Ranged V2: ammo and quiver, enemy ranged AI, reach weapons.
