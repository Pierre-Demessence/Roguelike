# Plan: Combat and stat correctness (M0 group 1)

## Goal

Make heals, level-ups, ranged shots and throws compute with the numbers the player sees: effective maxima, effective attributes, the fired or thrown item's own stats, and one ranged hit-chance function shared by the resolver and the targeting tooltip. Delete the unused `MIN_DAMAGE`.

## Acceptance criteria

Heals and level-up

- WHEN an entity drinks a healing potion, THE SYSTEM SHALL cap the healed HP at its effective max HP (`getEffectiveMaxima`), not the base `fighter.maxHp`.
- WHEN a thrown healing potion hits a fighter that survives the impact, THE SYSTEM SHALL cap the heal at that fighter's effective max HP.
- IF current HP is already at or above the effective max HP THEN THE SYSTEM SHALL heal 0 and never lower HP.
- WHEN an entity levels up, THE SYSTEM SHALL raise HP and MP by the increase of the effective maxima and cap them at the new effective maxima.

Ranged shots

- WHEN a ranged shot resolves against a fighter at Chebyshev distance `d`, THE SYSTEM SHALL use the hit chance `clamp(50 + (accuracy - evasion) * 2.5 - d * accuracyFalloffPerTile, 5, 100)`, where `d` is the distance to the fighter actually hit (strict friendly fire), not to the clicked tile.
- WHEN a ranged shot resolves, THE SYSTEM SHALL compute accuracy and crit chance from the fired weapon's `accuracyBonus` and `baseCritChance`, whichever hand holds it.
- WHEN a ranged shot hits, THE SYSTEM SHALL add the DEX modifier to damage instead of the STR modifier.
- WHILE ranged targeting is active and the first fighter on the line to the hovered tile is visible to the player, THE SYSTEM SHALL show the hit chance the resolver would use against that fighter, computed by the same function, and the damage with the DEX modifier.
- WHILE ranged targeting is active and no visible fighter is on the line, THE SYSTEM SHALL show that there is no target instead of a hit chance.

Throws

- WHEN an entity throws an item, THE SYSTEM SHALL compute throw range and landing accuracy from effective STR and DEX (`getEffectiveAttributes`), as the targeting overlay already does.
- WHEN a thrown item lands on a fighter, THE SYSTEM SHALL compute accuracy and crit chance from the thrown item's own weapon stats (or the 1d2 default), not from the wielded weapon.
- IF a throw's resolved landing tile is impassable THEN THE SYSTEM SHALL land the item on the last passable tile before it on the trajectory (the thrower's own tile at worst).

Cleanup

- THE SYSTEM SHALL have no `MIN_DAMAGE` constant.

## Design

### Root causes

- Heals: `activateItem` (`src/systems/action-executor.ts:323`) and the thrown-potion branch of `throwItem` (`:605`) compute `min(amount, fighter.maxHp - hp)`. With CON gear, `hp` can exceed the base `fighter.maxHp`, so the result is negative and HP drops. `applyLevelUp` (`src/mechanics/progression.ts:218-229`) caps at the base maxima too.
- `CombatStats` bakes the wielded main-hand weapon into `accuracy` and `critChance` (`src/mechanics/combat.ts:167-169`). Melee already re-derives both per weapon (`performSingleAttack`, `combat.ts:328-333`); `throwItem` (`action-executor.ts:538-543`) and `rangedAttack` (`:718-729`) only swap `weapon`, so they keep the wielded weapon's accuracy and crit. `rangedAttack` folds falloff into `weapon.accuracyBonus`, which `resolveAttack` never reads for the hit check (`combat.ts:231`), so falloff is lost.
- `resolveAttack` always adds `strMod` to damage (`combat.ts:240`).
- The ranged tooltip uses `computeRangedAccuracy` (`src/mechanics/ranged.ts:18-29`), a throw-shaped formula (`95 + 3 * DEX_mod + bonus - falloff * d`) that ignores the defender's evasion, so it disagrees with the resolver.
- `throwItem` reads `fighter.attributes` (`action-executor.ts:461-462`), the base attributes; the overlay reads `playerStatus` (effective, `src/ui/ui-sync-listener.ts:29`).
- `resolveThrowLanding` (`src/mechanics/throw.ts:52`) returns the trajectory end even when it is a wall; LOS allows a wall as the endpoint.

### Changes

**`src/mechanics/combat.ts`**

- `computeHitChance(accuracy, evasion, penalty = 0)`: subtracts `penalty` (hit-chance percentage points) before the 5..100 clamp.
- `export interface AttackOptions { damageMod?: number; hitChancePenalty?: number }`; `resolveAttack(attacker, defender, blocksRemaining, options: AttackOptions = {})`. `damageMod` defaults to `attacker.strMod`; `hitChancePenalty` defaults to 0 and is passed to `computeHitChance`. `AttackResult.hitChance` therefore reports the penalized value.
- `export function withWeapon(stats: CombatStats, weapon: WeaponStats): CombatStats`: returns a copy with `weapon`, `accuracy = stats.accuracy - stats.weapon.accuracyBonus + weapon.accuracyBonus` and `critChance = weapon.baseCritChance + dexMod * CRIT_PER_DEX + lckMod * CRIT_PER_LCK`. `performSingleAttack` uses it and adds its dual-wield penalty on top; behaviour unchanged for melee.

**`src/mechanics/ranged.ts`** (the one ranged accuracy source)

- Delete `computeRangedAccuracy`.
- `findFirstFighterOnLine(world, trajectory): { id: EntityId; x: number; y: number } | undefined`: the loop now inline in `rangedAttack` (`action-executor.ts:675-686`), skipping the origin.
- `prepareRangedShot(world, attackerId, defenderId, weapon: WeaponStats, distance): { attackerStats: CombatStats; defenderStats: CombatStats; hitChance: number; options: AttackOptions }`: `attackerStats = { ...withWeapon(computeCombatStats(world, attackerId), weapon), isDualWielding: false, offHandWeapon: null }`, `options = { damageMod: attackerStats.dexMod, hitChancePenalty: distance * (weapon.accuracyFalloffPerTile ?? 0) }`, `hitChance = computeHitChance(attackerStats.accuracy, defenderStats.evasion, options.hitChancePenalty)`.
- `previewRangedShot(world, origin: Point, attackerId, weapon, target: Point, isVisible: (x, y) => boolean): { hitChance: number; targetName: string } | null`: Bresenham line, `findFirstFighterOnLine`, `null` when none or not visible, otherwise `prepareRangedShot(...).hitChance` with the distance to that fighter.

`rangedAttack` uses `findFirstFighterOnLine`, computes `distance` to the hit fighter, calls `prepareRangedShot` and `resolveAttack(prep.attackerStats, prep.defenderStats, blocks, prep.options)`. The ranged module imports `computeCombatStats` from combat; combat must not import ranged (no cycle).

**Falloff units.** `accuracyFalloffPerTile` is hit-chance percentage points per tile, applied after the accuracy-versus-evasion term and before the clamp. Hand Crossbow (falloff 5, `src/content/base-types.ts:17`) at 4 tiles: -20 points. Rejected: falloff in accuracy points (each worth 2.5 percentage points), which would cost that crossbow 75 points at its 6-tile range.

**Tooltip.** `enterRangedTargeting` (`src/ui/ranged-targeting.ts`) gains a last parameter `previewShot: (x: number, y: number) => { hitChance: number; targetName: string } | null`. `tooltipInfo` shows `Hit chance: 42% (Goblin)`, or `Hit chance: no target` when `previewShot` returns null, then `Range: N` and `Damage:` with `dexMod + damageBonus`. `Game` (`src/game/game.ts:1195`) passes a closure reading `this.world`, `this.playerId` and the player's `Vision.visible` (via `visionIndex`) at call time, calling `previewRangedShot`.

**Throws (`throwItem`).**

- `const attrs = getEffectiveAttributes(ctx.world, ctx.entityId)`; `strMod`/`dexMod` from `clampStat(attrs.str|dex)`.
- `throwStats = { ...withWeapon(attackerStats, throwWeapon), isDualWielding: false, offHandWeapon: null }`. Thrown damage keeps STR (design: thrown items resolve "as an attack").
- `resolveThrowLanding`: after the shortfall step, walk `resolvedIndex` back while `isBlocked(trajectory[i])` and `i > 0`, then run the accuracy and deflection step from that tile.

**Heals.** A local helper in `action-executor.ts`, `healFighter(world, id, amount): number`, computes `max(0, min(amount, getEffectiveMaxima(world, id).maxHp - fighter.hp))`, applies it and returns it; both heal sites use it. `applyLevelUp` reads `getEffectiveMaxima` before and after the base maxima change: `hp = min(after.maxHp, hp + max(0, after.maxHp - before.maxHp))`, same for MP.

### Edge cases

- Ranged shot into open space: no fighter, no hit chance, `'ok'` as today.
- Visible-only preview: a hidden fighter on the line still takes the shot, but the tooltip says "no target" (no information leak).
- Throw at a wall at distance 1: the item lands on the thrower's tile.
- A hit-chance penalty larger than the base never goes below 5% (floor kept, `docs/decisions.md` Combat).

### Out of scope (to `docs/backlog.md`)

- Throw tooltip shows landing accuracy only, not the hit chance against the fighter at the landing tile.
- A ranged weapon in a hand slot also counts as a melee weapon (and dual-wields as an off-hand weapon) in `computeCombatStats` (`combat.ts:131-157`).
- `CombatStats.maxHp`/`maxMp` derive from attributes and ignore `fighter.maxHp`, disagreeing with `getEffectiveMaxima`; only tests read them (`combat.ts:172-173`).

## Checklist

Every item but the cleanup starts with a test that fails on the current code; run it and see it fail before changing code. Stub randomness with `vi.spyOn(Math, 'random')` and restore it. Effective-attribute fixtures: equip an item with `enchantmentIds: ['ofConstitution' | 'ofStrength' | 'ofDexterity']` (+1 each), as in `src/mechanics/combat.test.ts:180`.

- [x] **1. Heals use effective max HP.** Tests in `src/systems/action-executor.test.ts` (`useItem` and `throwItem` sections): (a) player with a `+1 CON` item at HP = effective max drinks a heal potion: HP unchanged (fails today: drops by 1); (b) HP = effective max - 3, heal 10: HP = effective max (fails today: base max); (c) thrown potion on a target with a CON item, same two cases. Fix: `healFighter` helper, both call sites. Verify: `npx vitest run src/systems/action-executor.test.ts`.
- [x] **2. Level-up uses effective maxima.** Test in `src/mechanics/progression.test.ts`: fighter with a `+1 CON` item at full effective HP gains a level through `grantExperience`; expect `hp === getEffectiveMaxima(world, id).maxHp` (fails today: capped at base). Fix `applyLevelUp` per Design. Verify: `npx vitest run src/mechanics/progression.test.ts`.
- [x] **3. Combat helpers.** Tests in `src/mechanics/combat.test.ts`: `computeHitChance(0, 0, 20) === 30`, `computeHitChance(0, 0, 100) === 5`; `resolveAttack` with `damageMod` uses it instead of `strMod` (1d1 weapon, no crit, no armor); `withWeapon` swaps accuracy and crit (main weapon `accuracyBonus` 2 to one with -1: accuracy drops by 3). Add `AttackOptions`, the `penalty` parameter and `withWeapon`; refactor `performSingleAttack` to use `withWeapon`. Existing melee tests stay green unchanged.
- [x] **4. Ranged resolution: falloff, fired weapon stats, DEX damage.** Tests in the `rangedAttack` section of `action-executor.test.ts`: (a) shooter and target at 10 in all attributes, no gear, falloff 10, target 3 tiles away, `Math.random` 0.99: `AttackMissed.hitChance === 20` (fails today: 50); (b) friendly fire with falloff: an intermediate fighter at distance 1 gets `hitChance === 40`; (c) crossbow in `OffHand` with `accuracyBonus` 0 and a main-hand weapon with `accuracyBonus` 4: hit chance computed from 0 (fails today); (d) STR 18, DEX 10, 1d1 crossbow, `baseCritChance` 0, `Math.random` 0, unarmored target: `DamageTaken.amount === 1` (fails today: 9). Implement `findFirstFighterOnLine` and `prepareRangedShot` in `src/mechanics/ranged.ts`; rewrite the resolution part of `rangedAttack`. Delete the stale comments at `action-executor.ts:693-694` and `:715-717`.
- [x] **5. Ranged tooltip shares the resolver's function.** Tests: new `src/mechanics/ranged.test.ts`: `previewRangedShot` returns the same `hitChance` as the `AttackMissed` event of the same shot through `executeWorldAction` (same world, stubbed miss); returns null for an empty line and for a fighter on a non-visible tile. `src/ui/ranged-targeting.test.ts`: with a `previewShot` stub returning `{ hitChance: 37, targetName: 'Orc' }`, the tooltip contains `Hit chance: 37% (Orc)`; with null, `Hit chance: no target`; damage uses DEX (STR 18, DEX 10, 1d6: label shows no `+8`). Implement `previewRangedShot`, the new `enterRangedTargeting` parameter and the `Game` closure; delete `computeRangedAccuracy`. Update existing `ranged-targeting.test.ts` calls for the new parameter.
- [x] **6. Throws use effective attributes and the thrown item's stats.** Tests in the `throwItem` section: (a) STR 10 thrower with a `+1 STR` item throws at distance 6: `'ok'` (fails today: "Too far"); (b) DEX 10 thrower with a `+1 DEX` item throws at distance 3 (no shortfall roll), `Math.random` 0.66: `ItemThrown.accurate === true` (fails today: 65% base vs 68% effective); (c) thrower wielding a weapon with `accuracyBonus` 4 throws a potion at a fighter, `Math.random` stubbed for an accurate landing then a miss: `AttackMissed.hitChance` reflects accuracy 0, not 4. Fix per Design.
- [x] **7. Throw at a wall lands before it.** Tests: `src/mechanics/throw.test.ts`, `resolveThrowLanding` with an accurate roll and a blocked last tile returns the previous tile; blocked first tile returns the origin. `action-executor.test.ts`: throw at a `basalt_wall` tile 3 tiles away (`map.setTile`), accurate roll: the item's position is passable. Fix `resolveThrowLanding`.
- [x] **8. Delete `MIN_DAMAGE`** (`src/config/constants.ts:16`). No behaviour, so no regression test; verify with `npm run build` and a search showing no reference.
- [x] **9. Docs.** `docs/gamedesign/combat.md`, "Ranged and thrown attacks": ranged hit-chance formula with falloff in percentage points, DEX damage, the thrown item's own accuracy and crit, a throw at a wall landing before it; remove "The code adds STR today" and the backlog pointers. `docs/decisions.md`, Combat: one entry "Ranged shots use the melee hit check; falloff is hit-chance points" (why: AGI must protect against shots and the tooltip must match; rejected: the throw-style landing formula for ranged weapons, falloff in accuracy points). `docs/backlog.md`: delete the five `[M0]` entries this plan fixes (heals and level-up, ranged falloff and tooltip, ranged DEX, throws, `MIN_DAMAGE`) and add the three Out of scope lines.
- [x] **10. Verification.** `npm run lint` (baseline: 0 errors, 1 warning at `DevPowerBreakdown.tsx:46`), `npm run build`, `npm test` (baseline 909 passing; expect more), and `$env:SIM_RUNS=100; npx vitest run src/game/descent.sim.test.ts` (the M0 "done when" check, no merge or crash). Then peer review (Sonnet, read-only) against these acceptance criteria.
