# Early-game over-gearing

**Status:** parked until the M1 den slices (roadmap slices 3 and 4) decide between the power budget and authored encounter templates with depth bands ([roadmap](../roadmap.md), [encounter-locality.md](encounter-locality.md)). The bugs below hold either way.

**Symptom:** floor-1 monsters and loot routinely roll high-tier materials (Mithril, Adamantite, Gold), enchantments ("of Perception", "of Constitution", "of Luck") and `+1` enhancements. A floor-1 Goblin has been seen with *Gold Ring of Constitution, Mithril Dagger +1 of Perception, Gold Armor +1 of Dexterity, Hide Boots of Luck*. Early floors should look like wood and iron, mostly unenchanted.

## Constraint (product owner)

Avoid per-content depth gates ("this material only after depth X"): they are manual work that scales with content, and they defeat the power budget, where materials, enchantments and enhancements are meant to be gated implicitly by their `P` cost against the floor. The fix belongs in the picker and the budget shape.

## Measurements

Throwaway script, real content and picker, 300 goblins (`equipEnemy`) and 300 loot drops (`generateItem` at the loot target) per floor:

| Floor | `D` | Mean gear budget | Mean gear realized | Items per goblin | Enchanted | Enhanced | Loot target | Mean loot `P` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 84.0 | 11.8 | 18.6 | 3.3 | 88 % | 26 % | 71.4 | 15.3 |
| 3 | 101.0 | 28.3 | 34.2 | 6.1 | 89 % | 36 % | 85.8 | 16.3 |
| 5 | 118.4 | 44.1 | 48.3 | 7.4 | 89 % | 46 % | 100.7 | 17.3 |
| 10 | 163.0 | 78.7 | 75.8 | 8.9 | 91 % | 60 % | 138.5 | 19.8 |

Floor-1 monster materials, by count: copper 101, iron 95, gold 77, cloth 76, silver 72, adamantite 63, steel 62, wood 58, mithril 57. Every one of the twelve most frequent floor-1 loot results is enchanted.

## Pipeline

1. `targetP = D(floor) * (1 ± VARIANCE)` per monster ([default-monsters.ts](../../src/map/generation/population/default-monsters.ts)).
2. `solveMonsterLevel` spends `RACE_FRACTION * targetP` on levels; `equipBudget = targetP - raceP` ([monster-level.ts](../../src/mechanics/power/monster-level.ts)).
3. `equipEnemy` shuffles all slots and asks `generateItem` for `remaining / slotsLeft` per slot ([equip-enemy.ts](../../src/mechanics/power/equip-enemy.ts)).
4. `generateItem` enumerates every (base, material, enhancement, enchantment) candidate and weighted-picks by `spawnWeight` product times a symmetric Lorentzian fit to the target ([item-gen.ts](../../src/mechanics/power/item-gen.ts)). Enhancement is capped at `ceil(floor / 2)`.
5. Loot runs the same picker at `D(floor) * LOOT_FACTOR * (1 ± VARIANCE)` ([default-loot.ts](../../src/map/generation/population/default-loot.ts)).

## Causes, by impact

### 1. Loot targets an entity-sized number for one item

`lootBaseP = D(floor) * LOOT_FACTOR` ([default-loot.ts:51](../../src/map/generation/population/default-loot.ts#L51)) is 71 on floor 1, the scale of a whole creature. The strongest item is about 31 P. Every candidate sits below the target, so the fit favours the top of the range: the most expensive materials, an enchantment and the allowed enhancement.

### 2. The candidate count is a hidden rarity dial

`generateItem` gives each combination its own tickets. Per (base, material, enhancement) there is one unenchanted candidate and about nine enchanted ones, and enhancements double the count again. With uniform `spawnWeight`, about 90 % of the prior mass is enchanted before the fit is applied, which matches the measured 88 to 91 % at every depth. A one-sided fit (option G below) makes this worse: inside the flat region the pick is the count alone.

### 3. Material and enchantment costs are below the noise

Iron to Adamantite is +6 P on a 15 P dagger; every shield material prices the same (shields have no `blockValueMod` in `src/content/materials.ts`); every ring and amulet material prices 0, since accessories have no intrinsic stats. An enchantment costs 0.4 to 1 P. The jitter on a floor-1 target is ±21 P. `P` cannot tell iron from mithril on floor 1, so "gated by `P` cost" cannot work at these magnitudes. Root cause in [power-measurement.md](power-measurement.md) §1.

### 4. A slot cannot stay empty, and negative items refund the overshoot

`equipEnemy` fills every visited slot while `remaining > 0`, and the picker has no "nothing" candidate. Weapons cost at least 12.6 P, so a floor-1 budget of 12 P with a per-slot target near 1 still receives a full weapon: realized gear overshoots the budget by 58 % on floor 1. Gold armour (-1.5 P), gold helmets, greaves and gauntlets (-4.5 P) are the cheapest candidates in their slots, so after an overshoot the picker reaches for gold. That is why gold is the third most frequent floor-1 material and how "Gold Armor +1 of Dexterity" lands on a goblin.

### 5. Jitter lands on the gear

`VARIANCE` applies to the whole target, but race power is fixed at level 1 on early floors, so the whole ±21 P lands on gear: a floor-1 goblin's budget ranges from 0 to about 30 P, more than a warrior's 26 P kit.

### 6. The fit is symmetric (minor)

Items far below the target lose tickets the same way items far above do. This is real but only matters once causes 1 to 3 are fixed.

## Options (no per-content depth gates)

- **A. Size loot per item.** Give loot its own per-item target, for example the premium allowance below plus a baseline item, instead of a fraction of `D`. Fixes cause 1.
- **B. Budget the premium, not the absolute `P`.** `premium(item) = P(item) - P(same base, baseline material, no enhancement, no enchantment)`. The floor grants a premium allowance that grows with depth (near 0 on floor 1); the base type is chosen by slot and `spawnWeight`, then material, enhancement and enchantment spend the premium. This is an automatic depth gate computed from `P`, so it keeps the constraint while removing the noise of cause 3. Baseline materials are already marked in `materials.ts` ("Baseline, above is worse").
- **C. Pick axis by axis.** Roll "enchanted?" with its own probability (rising with depth or premium), then which enchantment; likewise for enhancement. The number of enchantments stops being a weight. Fixes cause 2.
- **D. Allow empty slots.** Add a `P = 0` "nothing" candidate per slot, and let archetypes restrict slots (`allowedSlots` already exists). With B in place, a restricted slot list no longer concentrates the budget into one slot. Fixes cause 4.
- **E. Jitter the gear, not the total.** Apply `VARIANCE` to the gear (or premium) share only, or use an additive variance. Fixes cause 5.
- **F. Price material on every category.** Shields need a material term (block value or a `powerModifier`); jewelry needs one per material, or a single jewelry material. Without it, material choice on those slots is uniform.
- **G. One-sided fit.** Full weight at or below the target, steep drop above. Only after C.
- **H. Rarity ladder through `spawnWeight`.** Works, but authoring `mithril: 5` is a depth gate in another form; B gets the same result from `P`.

Rejected: a tighter softness on its own (cannot sharpen a fit `P` cannot resolve), a higher `RACE_FRACTION` (no effect while race `P` exceeds the share), slot allow-lists on their own (concentrate the budget), and a hard "naked below threshold" rule (B and D cover it).

## Recommended direction

A, B, C and D together, then E. Zero-anchoring attributes ([power-measurement.md](power-measurement.md) option A) makes E nearly free. G and H stay as tuning dials.

If the den slices move monster generation to authored dens, B, C and D still apply to the gear dens give their members and to floor loot.

## Open

- What premium allowance per floor reads right? Floor 1 plain, a `+1` or one enchantment around floor 3, a high-tier material around floor 6 is a starting guess to test in the dev overlay.
- Should gold stay a bad armour material (a price trap the player learns), or move to jewelry only?
