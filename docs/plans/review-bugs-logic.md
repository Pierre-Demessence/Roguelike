# Review 3: Bugs, game logic

Scope: `src/mechanics/`, `src/systems/`, `src/map/`, `src/content/`, `src/components/`, `src/game/`, `src/config/`, `src/types/`. The two bugs already in `docs/backlog.md` are not re-reported; finding 5 only widens the first one.

Status tags: **run** = reproduced with a throw-away vitest file kept outside the repo (scratchpad, not committed; outline given so it can be recreated); **read** = inferred from the code only.

## Summary

- Baseline: `tsc --noEmit` clean, 79 test files / 877 tests pass, `eslint src` has 1 pre-existing warning (`DevPowerBreakdown.tsx:46`). The suite does not cover any finding below.
- Combat resolution and the power-budget pipeline hold up; the defects cluster in turn handling, the base-vs-effective stat split, ranged combat, and level-transition lifecycle.
- Top three: (1) a player killed on the turn they descend is carried alive into the next floor; (2) every rejected player action still runs the AI and regen; (3) the descent id collision also hits inventory and equipment ids, not just the player id.
- Also confirmed by run: a heal potion drunk with CON gear lowers HP (29 → 23), and ranged distance falloff has no effect on hit chance.

## Findings

### 1. Death on the descent turn is lost; the player arrives alive on the next floor

- **Severity:** important. **Effort:** S. **Status:** transfer step run; full path read.
- **Where:** `src/game/game.ts:146-160` (`applyNext()` at 149, death check at 158), `src/game/game.ts:538`, `src/game/world.ts:132-158`, `src/systems/ai.ts:163-175`, `src/mechanics/combat.ts:388-417`.
- **What is wrong:** `descend` only queues the scene swap (`game.ts:538`). The AI system still runs later in the same tick (`ai.ts:169-174`) and can kill the player, which adds the `dead` tag in the old world (`combat.ts:401`). In `onTickComplete` the queued transition is applied first (`game.ts:149`), then `this.world.dead.has(this.playerId)` is evaluated against the new world (`game.ts:158`). `transferPlayer` re-adds `players`, `blockers`, `playerControlled`, `activeTurn` and `cameraTarget` (`world.ts:153-157`) but not `dead`, and the engine's `transferEntity` does not copy tags (engine `src/world.ts:641-681`). The death check therefore sees a live player.
- **Scenario:** HP 3, an orc adjacent to the stairs. Press descend; the orc hits for 5. The log shows the death, then floor 2 loads. The player has `hp <= 0`, a `%` corpse glyph and name "remains of …" (`killEntity` mutated the renderable, `combat.ts:396-400`), no `dead` tag, and `regenSystem` (`regen.ts:17-34`) heals them. Game over never fires, so permadeath is skipped.
- **Reproduction (run, transfer part):** `a = new World(); pid = createPlayer(a, …); a.dead.add(pid); b = new World(); b.transferPlayer(pid, a); b.dead.has(pid)` is `false`. Test outline for the full path: a `Game`-level test with an adjacent monster and `hp = 1` on a stairs tile, submit `descend`, assert `state === 'dead'`.
- **Direction:** check player death before applying the transition, or drop the queued transition when the player is dead; `transferPlayer` should also carry the `dead` tag.

### 2. A rejected or impossible player action still costs a full turn

- **Severity:** important. **Effort:** M. **Status:** read.
- **Where:** `src/systems/player-action.ts:49-58`, `src/game/game.ts:622-624` and `1153-1154`, `src/game/game.ts:133-139`, `src/systems/action-executor.ts:25-29`, `src/systems/ai.ts:160`.
- **What is wrong:** `executeWorldAction` returns `'blocked'` / `'invalid'` / `'missing-component'`, but `playerActionSystem` discards the result (`player-action.ts:50`). `handleInput` and `submitAction` always call `runSystems()`, so the tick runs the AI, regen and FOV and increments `turnNumber` and `gameSeconds` (`game.ts:135-136`). The only consumer of `ActionResult` is the AI's `tryMove` (`ai.ts:160`).
- **Scenario:** with a goblin two tiles away, walking into a wall, pressing `g` with nothing on the floor, pressing `>` off the stairs ("There are no stairs here"), or trying to equip an item whose requirements are not met each give the goblin a free step or attack. A mistyped key in a fight costs HP.
- **Evidence the intent is "free":** the repo treats non-actions as free elsewhere (`docs/plans/done/context-menu.md:133` "Does NOT consume a turn", `docs/plans/done/reactive-ui-sync.md:208`, and `reorderInventory` / `examine` are handled before the tick at `game.ts:1130-1151`). No doc says a rejected action is meant to cost a turn (inferred).
- **Reproduction:** `Game` with a monster in view, put the player against a wall, press the wall direction, compare `turnNumber` and monster position before and after. Unit outline: `createTestContext` with `pendingAction = { type: 'move', dx: -1, dy: 0 }` into a wall, run `playerActionSystem` then `aiSystem`; the monster moves.
- **Direction:** have `playerActionSystem` record whether the action spent a turn on the `TurnContext`, and make the later systems and the turn counters no-op when it did not. `wait` stays `'ok'`.

### 3. Potion healing is capped by base max HP; with HP above that cap the potion removes HP

- **Severity:** important. **Effort:** S. **Status:** run.
- **Where:** `src/systems/action-executor.ts:323` (drink) and `:605` (thrown potion hits a target), `src/mechanics/progression.ts:228`; correct pattern at `src/systems/regen.ts:24-27`, `src/mechanics/effective-attributes.ts:36-52`, `src/systems/action-executor.ts:175-197`.
- **What is wrong:** `fighter.maxHp` is the base maximum; gear enchantments raise the effective maximum through `getEffectiveMaxima`. Regen, the status panel (`ui-sync-listener.ts:30`) and equip/unequip (`action-executor.ts:195`) use the effective maximum. The potion code uses `fighter.maxHp`, so `healed = min(amount, maxHp - hp)` is negative whenever `hp > maxHp`, and `fighter.hp += healed` lowers HP; the log prints "healing -6 HP". Level-up has the same split: `Math.min(fighter.maxHp, …)` (`progression.ts:228`) pulls HP above the base cap down to it (read, not run).
- **Scenario (run):** armor with six `ofConstitution` enchantments: base max HP 23, effective 29. At HP 29, drinking a Health Potion leaves HP 23. The same happens for a thrown potion that hits an equipped target.
- **Direction:** use `getEffectiveMaxima` in the three places, or expose a single "max HP of entity" helper. Clamp the heal at zero.

### 4. Ranged combat: distance falloff is never applied, the targeting preview shows another formula, and damage uses STR instead of DEX

- **Severity:** important. **Effort:** M. **Status:** run (falloff), read (the rest).
- **Where:** `src/systems/action-executor.ts:693-695` and `715-733`, `src/mechanics/combat.ts:167`, `:231`, `:240`, `src/mechanics/ranged.ts:14-30`, `src/ui/ranged-targeting.ts:45-54`, `src/content/base-types.ts:17`, `docs/gamedesign/combat/combat-formulas.md:105-107`.
- **What is wrong:**
  - `rangedAttack` subtracts `distance * falloffPerTile` from a copy of the weapon's `accuracyBonus` (`:719-722`), but `resolveAttack` computes hit chance from `attackerStats.accuracy` (`combat.ts:231`), which `computeCombatStats` already baked from the unmodified weapon (`combat.ts:167`) and which `rangedStats` copies (`:723-728`). The adjusted `accuracyBonus` is never read. Falloff has no effect.
  - The targeting tooltip calls `computeRangedAccuracy` (`ranged.ts:18-30`), the throw formula (`95 + 3*dexMod + bonus - distance*falloff`, clamped 5-99), while the shot resolves with the melee formula (`50 + (accuracy - evasion) * 2.5`). The percentage shown has no relation to the real chance.
  - Damage adds `strMod` for every attack (`combat.ts:240`); the design says ranged uses `DEX_mod` (`combat-formulas.md:105-107`, `attributes.md:9`). The tooltip also shows `strMod` (`ranged-targeting.ts:22,48`). The code looks like the side that deviates from the design (inferred); the design needs a decision either way.
- **Scenario (run):** hand crossbow (falloff 5 per tile) fired at an identical dummy at distance 1, 3 and 6: reported `hitChance` is 50, 50, 50. The tooltip formula gives 90, 80, 65 plus 3 per DEX modifier point (computed by hand from `ranged.ts:18-30`, not run).
- **Reproduction outline:** `createPlayer`, equip a `handCrossbow` in the main hand, spawn a dummy at each distance, collect `hitChance` from `DamageTaken` / `AttackMissed` events.
- **Direction:** one accuracy function used by both the resolver and the tooltip; apply falloff to `rangedStats.accuracy`; decide STR vs DEX for ranged damage and align the doc or the code.

### 5. The descent id collision also corrupts inventory and equipment ids (widens backlog bug 1)

- **Severity:** important. **Effort:** S (same fix as backlog bug 1, if it covers items). **Status:** run.
- **Where:** `src/game/game.ts:416-433`, `src/game/world.ts:132-151` (`transferEntities` for items).
- **What is wrong:** the backlog entry describes the player id only. The items go through the same path: the new world is populated first, then the player's inventory and equipment ids from the old world are claimed in it (`world.ts:135-151`). Starting equipment ids sit just above the player's id in the old world, so they land on populated entities as well.
- **Scenario (run, 60 simulated floor 1 → 2 descents with the warrior, stone-dungeon, same call order as `generateLevel`):** the player's id was already live in the new world in 54/60 descents and AI components ended up on the player in 8-9/60. 172 of the carried item ids were also owned by a monster in the new world, 38 carried items still had a map position (item visible on the floor while in the inventory), and 32 had an `AI` or `Fighter` component.
- **Direction:** the backlog fix (transfer or reserve before population) must cover the inventory and equipment ids too; add a test that asserts every transferred id was free in the target world.

### 6. The dungeon seed is never used, and monster/loot gear ignores the seeded RNG

- **Severity:** minor. **Effort:** M. **Status:** run (gear), read (seed).
- **Where:** `src/map/game-map.ts:196`, `src/game/game.ts:112,504,692,1061`, `src/map/generation/population/monster-spawning.ts:187`, `src/map/generation/population/default-loot.ts:148`, `src/mechanics/power/range-gating.ts:109`, `src/mechanics/combat.ts:232,243,258,264`, `src/mechanics/dice.ts:8`, `src/mechanics/throw.ts:47,56,68`.
- **What is wrong:** `Game.worldSeed` is generated, saved and restored, but `generateDungeon` draws its own `Math.random()` base seed (`game-map.ts:196`) and never receives it. Inside a seeded floor, `equipEnemy({ equipBudget, floorD })` and `generateItem({ floorD, targetP })` omit the `rng` option, so they fall back to `Math.random`. All combat, dice and throw rolls are unseeded as well.
- **Scenario (run):** `runTheme` twice with seed 12345, depth 6, stone-dungeon: tiles are identical and monster positions are identical, but the equipment lists of the same monsters differ (e.g. the Skeleton Priest at (54,24) carries a different set each time). At game level the floors differ on every run because of `game-map.ts:196`.
- **Why it matters:** no floor can be reproduced from a report, no seed-based feature (daily seed, replay) is possible, and tests that need exact outcomes must stub `Math.random`.
- **Direction:** derive each floor seed from `worldSeed` and the depth, pass `ctx.rng` to `equipEnemy` and `generateItem`; leave combat rolls on a separate stream.

### 7. Throwing at a wall tile puts the item inside the wall; throw range and accuracy ignore gear bonuses

- **Severity:** minor. **Effort:** S. **Status:** run (wall), read (attributes).
- **Where:** `src/systems/action-executor.ts:461-462`, `:481-491`, `:621-623`, `src/ui/throw-targeting.ts:32`, `src/ui/targeting.ts:31-62`, engine `src/modules/grid-based/visibility.ts:158-179`.
- **What is wrong:**
  - `hasLineOfSight` ignores the destination tile, and `validateTarget` checks only bounds, range and line of sight; the throw config has no walkability validator. A wall can be the target. `resolveThrowLanding` uses `isBlocked` only to deflect inaccurate throws, so an accurate throw lands on the wall tile and `positions.set` (`:622`) puts the item there. It is unreachable and not drawn.
  - `throwItem` reads `fighter.attributes.str/dex` (`:461-462`) where `computeCombatStats` and every other path use `getEffectiveAttributes`, so `+STR` / `+DEX` gear does not change throw range or accuracy.
- **Scenario (run):** with `Math.random` stubbed to 0, throw a potion at a wall tile 3 squares away: the item's position is the wall tile, `map.isBlocked` is true.
- **Direction:** land on the last passable tile of the trajectory when the target is blocked; use effective attributes.

### 8. A failed floor generation leaves the game with an empty world and no rollback

- **Severity:** minor. **Effort:** S. **Status:** read; generation failure itself not observed.
- **Where:** `src/game/game.ts:196-199`, `:416-445` (new `World` assigned at 424, `generateDungeon` at 427), `src/map/game-map.ts:215-217`.
- **What is wrong:** `generateLevel` replaces `this.world` before generation; `generateDungeon` throws when all 24 attempts fail. `applyDescend` has already incremented `dungeonLevel`. The exception escapes from `onTickComplete`, leaving `this.world` an empty world, the old `this.map`, and the player in neither.
- **Likelihood:** low. 0 failures in 300 `runTheme` calls (stone-dungeon and volcanic, depth 5, 150 each). Rare themes or larger sizes could change that.
- **Direction:** generate into a local world and swap only on success; restore `dungeonLevel` on failure.

### 9. Lava damage is declared but never applied

- **Severity:** minor. **Effort:** M. **Status:** read.
- **Where:** `src/content/tiles.ts:51-64`, `src/types/tile-registry.ts:21-22`, `src/content/floor-schedule.ts:11`.
- **What is wrong:** `lava` is passable and defines `onEnter` (8 fire) and `onTurn` (4 fire); no code reads `onEnter` or `onTurn` (grep over `src` finds only the type and the definition). Volcanic floors (depth 5+) generate lava the player and monsters walk through unharmed, at 3x movement cost only.
- **Note:** the prototype rule in `AGENTS.md` allows missing systems; this is a missing system, not a content gap, so it belongs on the backlog.

### 10. Unit mismatch for armor penetration and an unused damage floor constant

- **Severity:** minor. **Effort:** S. **Status:** read.
- **Where:** `src/mechanics/combat.ts:279`, `docs/gamedesign/combat/combat-formulas.md:173,205,211`, `docs/gamedesign/combat/README.md:61`, `src/mechanics/power/weights.ts:77`, `src/config/constants.ts:16`.
- **What is wrong:** the code treats `armorPenPercent` as a fraction (`armor * (1 - armorPenPercent)`); the docs define it as a percentage (`/ 100`, "Magic weapon: 50%"). A weapon authored per the doc with `armorPenPercent: 50` makes `effectiveArmor` clamp to 0 (full pen). No content sets the field today, and the power weight (0.05 per point) fits a fraction, so the code is probably the intended side (inferred). `MIN_DAMAGE` (`constants.ts:16`) is unused; the docs say there is no damage floor.
- **Direction:** pick one unit, fix the doc, delete the constant.

## Ruled out by running (no finding)

- Monster encumbrance: 0 of about 1,000 populated monsters (both themes, depths 1-20) are above the burdened threshold, so gear weight does not immobilize monsters.
- Generation failure: 0 of 300 `runTheme` calls (finding 8's trigger).

## Out of scope

- `docs/gamedesign/combat/combat-formulas.md:61-62` gives regen constants of 0.15; code has 0.015 (`config/constants.ts:36-37`, commit 9778f88). Docs stale (review 1).
- `src/systems/player-action.ts:9-20` and `src/game/game.ts:1135-1143` duplicate the `reorderInventory` logic (review 2).
- `Game` registers `keydown` / `beforeunload` listeners and an interval in its constructor and never removes them (`game.ts:169-171`) (review 4).
- `Game.worldSeed` is persisted though unused (`persistence/save-load.ts:67`) (review 4).
- `validateGrid` BFS uses `queue.shift()` (`map/generation/validation.ts:56-73`), quadratic on large maps; performance only (review 2).
- Untracked `.playwright-mcp/` appears in `git status` besides the already-known `.obsidian/` and `.VSCodeCounter/` (review 1).
- ESLint warning `react/no-array-index-key` at `src/ui/components/DevPowerBreakdown.tsx:46` (pre-existing, review 4).
