# Power budget health

Status: all items done and peer-reviewed (one round, no blocking findings). Delete this plan in the final commit.

## Goal

Make `P` a fair measure and make the picker respect depth, so floor-1 monsters and loot look like floor 1 and every budget dial means what it says. Delivers [power-measurement.md](../research/power-measurement.md) (trimmed to the remaining options) options A, B, D and `early-game-overgear.md` (deleted with this work; options F, G, H are in `docs/backlog.md`) options A, B, C, D, E. Encounter locality is out of scope.

## Acceptance criteria

Measurement:

- PM1. WHEN `P` prices attributes, THE SYSTEM SHALL price `(stat - 10) * weight`, so a race with all-10 attributes and no HP, MP or regen prices 0, and pAttrsDelta is unchanged.
- PM2. WHEN `P` prices a weapon, THE SYSTEM SHALL price mean damage `damageDice * (damageSides + 1) / 2 + damageBonus` at one weight, and crit as `(baseCritChance / 100) * (critMultiplier - 1) * meanDamage` at that same weight, so a 2d6 weapon's damage term is twice a 1d6 weapon's.
- PM3. WHEN `P` prices a race at a level, THE SYSTEM SHALL price every HP point at one weight and every MP point at one weight, using the same totals as `deriveMaxHp` / `deriveMaxMp` without the CON / INT term (`baseHp + level * hpGrowth`), so level 1 includes one level of growth.
- PM4. WHEN a monster spawns at level `N`, THE SYSTEM SHALL give it the attributes a player of that race has after `N - 1` level-ups, and the level solver SHALL price those attributes.
- PM5. WHEN a generated candidate is instantiated, THE SYSTEM SHALL give the live item (`pEquippableFromEntity`) the same `P` as the candidate (`pick.P`), for weapons, armor, shields and accessories, with enhancement and enchantment.

Picker and population:

- OG1. WHILE the floor is 1, THE SYSTEM SHALL generate no enchanted, no enhanced and no above-baseline item, for monster gear and for loot.
- OG2. WHEN an item is generated, THE SYSTEM SHALL keep its premium (`P(item) - P(base in its baseline material, plain)`) at or below `premiumAllowance(floor)`.
- OG3. WHEN loot is generated, THE SYSTEM SHALL pick the base type by `spawnWeight`, then aim its premium at `LOOT_FACTOR * premiumAllowance(floor)` with jitter, never at an entity-sized `P`.
- OG4. WHEN the picker weighs candidates, THE SYSTEM SHALL give "enchanted" and "enhanced" a fixed prior share each, split among their options, so the number of enchantments or enhancement levels does not change the enchanted or enhanced share.
- OG5. WHEN a monster is equipped, THE SYSTEM SHALL allow a slot to stay empty, and mean realized gear `P` SHALL stay within ±15 % of the mean gear budget on floors 1, 3, 5 and 10.
- OG6. WHILE the floor is 1, THE SYSTEM SHALL give a main-hand weapon to at least 90 % of monsters that can hold equipment.
- OG7. WHEN a monster's target is computed, THE SYSTEM SHALL solve its level from the unjittered `D`, and apply `VARIANCE` to the gear budget only.
- OG8. WHILE the floor is 1, THE SYSTEM SHALL solve the default races to level 1 (`RACE_FRACTION` retuned to the zero-anchored scale).
- OG9. WHEN an accessory is generated, THE SYSTEM SHALL give it an enchantment, or not generate it.

OG1, OG5, OG6 and an enchanted share of at most 50 % on floor 10 are checked by a seeded distribution test.

## Design

### Measurement (`src/mechanics/power/`)

- **Zero anchor (PM1).** `pBaseRace` adds `(race.baseStats[key] - 10) * attributeWeight(key)`; `pAttrsDelta` keeps pricing the deviation from the race baseline. Every entity shifts by the same constant (68 today), so differences of `P` are unchanged and the change acts only through the ratio dials (`VARIANCE`, `RACE_FRACTION`, `LOOT_FACTOR`, `alpha`, the fit softness). The `10` is `ATTRIBUTE_BASELINE`, next to `attributeModifier` (`src/mechanics/dice.ts`), not a second literal.
- **Mean damage (PM2).** `weights.ts` replaces `damageDice`, `damageSides`, `damageBonus` and `critMultiplier` with one `meanDamage` weight (2.0, the current `damageBonus` weight, so material and enhancement damage keep their price). `baseCritChance` stays a 0..100 percent and is priced only through the crit term. Since crit and dice depend on the whole weapon, item `P` is computed from the item's final stats: one pure function builds final `Equippable` stats from (base, material, enhancement, enchantments), shared by `materialItem` and by the picker, and `pModifiedBaseTypeMaterial` prices that result with `pEquippable`. `pBaseTypeMaterial`, `pEnhancement` and `pEnchantment`'s weapon branch become differences of that function, or are removed where nothing else reads them. Expected effect: an iron Long Sword drops from 15 to about 7.4 P, an iron battleaxe from 22 to about 13.3, Vicious from 0.5 to about 0.1 (it is weak in combat).
- **One HP price (PM3).** `RaceStatWeights` becomes `{ hp, hpRegen, mp, mpRegen }` (0.2, 4, 0.15, 3: the current base prices); `pBaseRace` prices `hp * (baseHp + level * hpGrowth)` and the MP equivalent. CON's per-level HP stays outside `P` (priced through CON's flat weight, a known gap for research option C). A human's race `P` per level becomes about 0.9 from pools plus 6 from attributes.
- **Monster growth (PM4).** A pure `attributesAtLevel(race, level)` in `progression.ts` replays `computeRawGrowth` / `applyAttributeGrowth` from the race baseline with an empty carry, so it matches a player who levelled from 1. `spawnOneMonster` passes it as `attributeOverrides`. `solveMonsterLevel` prices `pBaseRace(race, level) + pAttrsDelta(attributesAtLevel(race, level), race)`; growth is near-linear, so the closed form stays, with one ±1 check around the rounded level.

### Picker (`item-gen.ts`, `equip-enemy.ts`)

- **Baseline material.** `Material` gains `baseline?: true` on Cloth, Leather, Iron and Wood (the materials `materials.ts` already marks as baselines). `baselineP(base)` is the lowest `P` among compatible baseline materials, plain; a base with no compatible baseline uses its cheapest compatible material. Premium is `P(candidate) - baselineP(base)` and may be negative (Gold armour).
- **Allowance (OG1, OG2).** `premiumAllowance(floor) = PREMIUM_PER_FLOOR * (floor - 1)` in `encounter-tuning.ts`, `PREMIUM_PER_FLOOR = 1.2`: 0 on floor 1, about one enchantment or `+1` on floor 3, a high-tier material (about 6 P of premium) on floor 6. Over a 7 to 9 item kit this grows about as fast as `GROWTH_LINEAR = 8`, so deep gear budgets stay reachable. Candidates above the allowance are filtered out; `maxEnhancementForFloor` stays as an extra cap (AGENTS.md invariant).
- **Two stages.** `generateItem` first picks the base type: weight `spawnWeight * fit(targetP, baselineP(base))` when the caller gives an absolute `targetP` (monster slots), `spawnWeight` alone when it gives a `premiumTarget` (loot). It then picks (material, enhancement, enchantment) for that base among candidates within the allowance: weight `prior * fit(premiumTarget, premium)`, where a monster slot's `premiumTarget = clamp(targetP - baselineP(base), 0, allowance)`.
- **Axis priors (OG4).** Prior = `spawnWeight(material) * enhancementPrior * enchantmentPrior`. "No enchantment" weighs `1 - ENCHANT_PRIOR`; each allowed enchantment weighs `ENCHANT_PRIOR * spawnWeight / Σ spawnWeight`. Same for enhancement levels with `ENHANCE_PRIOR`. Start at 0.25 each in `encounter-tuning.ts`. Accessories drop the "no enchantment" option (OG9); an accessory base with no affordable enchantment is skipped.
- **Empty slots and slot shares (OG5, OG6).** `equipEnemy` adds an "empty" outcome (`P = 0`) to the base stage. Uniform `remaining / slotsLeft` targets would leave the weapon slot a target near 2 on floor 1, where "empty" beats a 7 P weapon; instead each slot's target is `remaining * share(slot) / Σ share(remaining slots)`, `share(slot) = mean baselineP of its bases + premiumAllowance(floor)`. Slot order stays shuffled. Negative-premium candidates stay legal but lose on fit, so Gold stops acting as a refund.
- **Loot (OG3).** `default-loot.ts` calls `generateItem` with `premiumTarget = jitter(LOOT_FACTOR * premiumAllowance(floor))`. On floor 1 that is 0: plain baseline items.

### Population (`default-monsters.ts`, `spice-monsters.ts`, `monster-spawning.ts`)

- **Jitter (OG7).** `level` from `solveMonsterLevel(race, RACE_FRACTION * D)`; `equipBudget = jitter(max(0, D - raceP))`. Same in the spice pass at the shifted depth.
- **`RACE_FRACTION` (OG8).** Retuned to the share of race `P` in the mean starting combination on the new scale (about 0.44 with option E, measured after the measurement changes). The test asserts the floor-1 outcome, not the constant.

### Calibration

`D_0` keeps the same derivation. After PM1 to PM3 (hand estimate) it lands near 14 with the four kitless classes and near 20 without them; the spread is about 165 % and 79 %. Both stay above the 20 % flag: on a zero-anchored scale, starting kits really are that unequal (warrior 18 P of gear, mage 7). The flag then reports true kit imbalance; tuning the kits is out of scope.

### Edge cases and failure modes

- A slot whose bases all exceed the allowance cannot happen (premium 0 candidates always pass); a base with no compatible material is filtered as today.
- Negative `targetP` or zero budgets: `equipEnemy` returns no items, as today.
- Gearless races (`canHaveEquipment: false`) skip equipment; their unspent share is lost, as today.
- Saves: item stats are stored on the entity; only `P` changes, so saves load unchanged.

### Open decision

Research option E (calibrate `D_0` on classes with a kit) was not in the request. Without it, floor-1 monsters are sized to about 14 P and carry roughly one weapon, while a warrior starts near 25; with it, about 20 P (a weapon and two pieces of armor). Recommended: include it (a filter in `enumerateStartingCombos` plus a test), since zero-anchoring makes the kitless classes dominate `D_0`.

## Checklist

- [x] 1. Measurement. `weights.ts`, `p.ts`, `p-breakdown.ts`, `dice.ts`, `difficulty.ts`, `builders.ts` (shared final-stats function), `progression.ts` (`attributesAtLevel`), `monster-level.ts`, `monster-spawning.ts`. Tests for PM1 to PM5 in `p.test.ts`, `monster-level.test.ts`, `progression.test.ts`, and a candidate-versus-live consistency test in `item-gen.test.ts`. Existing tests that assert the old numbers are updated to the new formula, not deleted. Verify: `npm test`, `npm run lint`, `npm run build`.
- [x] 2. Picker. `materials.ts` (`baseline`), `types/material.ts`, `item-gen.ts` (two stages, allowance, priors, accessory rule), `equip-enemy.ts` (empty outcome, slot shares), `encounter-tuning.ts` (`PREMIUM_PER_FLOOR`, `premiumAllowance`, `ENCHANT_PRIOR`, `ENHANCE_PRIOR`). Unit tests for OG2, OG4, OG9 and the empty outcome. Verify as above.
- [x] 3. Population. `default-monsters.ts`, `spice-monsters.ts` (OG7), `default-loot.ts` (OG3), `RACE_FRACTION` retune (OG8), the `D_0` decision. A seeded distribution test (`src/map/generation/population/power-distribution.test.ts`) over 300 goblins and 300 loot drops per floor 1, 3, 5, 10 asserting OG1, OG5, OG6 and the floor-10 enchanted share. Verify as above, plus `SIM_RUNS=100` on `descent.sim.test.ts`.
- [x] 4. Docs. `power-budget.md` §1, §2, §4 and §6 to the new model; `docs/decisions.md` entries for the zero anchor and the premium budget; `power-measurement.md` trimmed to C and F (plus E if not done); `early-game-overgear.md` deleted, its F, G, H moved to `docs/backlog.md`; the delivered backlog entries deleted (loot target, empty slot, candidate count, the delivered parts of P mispricing, the kitless classes if E is done).
- [x] 5. Peer review, then the final report with before and after numbers from the distribution test.
