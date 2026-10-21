# Power budget

One number, `P`, measures how strong an entity or an item is. A second number, `D(floor)`, is the `P` a typical monster on that floor is sized to. Because both live on the same axis, spawning a monster, rolling a loot drop, equipping an enemy and checking starting-class balance are the same arithmetic. The math is in [src/mechanics/power/](../../src/mechanics/power/); the population layer that spends it is in [src/map/generation/population/](../../src/map/generation/population/) (see [Map generation](../technical/map-generation.md)).

`D` depends on the floor number and nothing else: the game does not scale to the player's live power.

## 1. The power function `P`

`P` is a real number; higher is stronger. It is additive by construction (weighted sums of stats). Combat is not: damage, hit chance and HP compound, so equal `P` is not equal strength. Where `P` and fight strength still diverge is in [research/power-measurement.md](../research/power-measurement.md).

### 1.1 Stat weights

[weights.ts](../../src/mechanics/power/weights.ts) is the only place power is tuned. The `P` of anything is the sum of `weight * stat` over its stats, so a new material with `+3 AC / -1 EV` is priced correctly with no extra bookkeeping.

| Group | Weights |
| --- | --- |
| Combat attributes (STR, DEX, CON, INT, WIL, AGI) | 1.0 each per point above 10, so no build is privileged |
| Utility attributes (PER, LCK) | 0.4 each per point above 10 |
| Weapon | mean damage 2 (crit included, see below), accuracy 0.5, armor penetration flat 1 and fraction 5 (a `0..1` value, so 0.05 per percent point), block bypass 0.05 |
| Armor | AC 1.5, EV 1.5 |
| Shield | block value 1, blocks per turn 1, block chance 0.05 |
| Item weight | 0 (encumbrance already prices it in play) |
| Race | HP 0.2 per point, HP regen 4, MP 0.15 per point, MP regen 3 |

Two rules keep the weights meaningful:

- **Attributes are zero-anchored.** An attribute is priced `(stat - 10) * weight`, the same `stat - 10` that combat reads (`ATTRIBUTE_BASELINE`, [dice.ts](../../src/mechanics/dice.ts)). A creature with all-10 attributes and no pools prices 0, so the ratio dials (`VARIANCE`, `RACE_FRACTION`, `LOOT_FACTOR`, `alpha`) scale power that does something in a fight instead of a constant.
- **A weapon is priced on its mean damage.** `meanDamage = damageDice * (damageSides + 1) / 2 + damageBonus`, and the crit term is `(baseCritChance / 100) * (critMultiplier - 1) * meanDamage` at the same weight. A 2d6 weapon therefore costs twice a 1d6 one before accuracy and crit.

All weights are positive and linear. Negative `P` comes from negative stat values or a negative `powerModifier`. The magnitudes are placeholders to tune from playtests; the shape (which stats are priced, their relative scale) is what the code relies on.

### 1.2 `powerModifier`

Properties that are not stat arithmetic (a Troll's extra regeneration, an enchantment's drawback) add an explicit `powerModifier`, summed beside the stat-derived total:

```text
P(thing) = P_stats(thing.stats) + thing.powerModifier
```

Base types, materials, races and enchantments all accept it; it defaults to 0. Today only `Bulky` (-1) sets one. Reaching for it on many entries means the weight table is missing a stat.

### 1.3 Items

Item power is priced from the item's **final stats** ([p.ts](../../src/mechanics/power/p.ts)). `finalItemStats(baseType, material, enhancement, enchantments)` ([item-modifiers.ts](../../src/mechanics/item-modifiers.ts)) builds them for the generator and for `materialItem` alike, and `pModifiedBaseTypeMaterial` prices that result plus the enchantments' attribute bonuses and `powerModifier`. Crit and dice depend on the whole weapon, so a part's price is a difference of whole-item prices, never a separate formula. A live item entity (`pEquippableFromEntity`) therefore has the same `P` as the candidate it was built from, as long as no base type or material sets a `powerModifier`: the entity does not store which base and material it came from, so it cannot add them back. See [Items](items.md) for how the axes compose.

### 1.4 Entities

```text
P(entity) = P_base(race, level) + P_attrs_delta(entity, race) + sum(P(item) for equipped items)
```

- `P_base(race, level)` prices the racial identity: HP and MP at `base + level * growth` (one price per point, the same totals as `deriveMaxHp` and `deriveMaxMp` without the CON and INT terms), regeneration, the race's baseline attributes above 10, and the race `powerModifier`.
- `P_attrs_delta` prices only the deviation of the entity's attributes from the race baseline, so an attribute is never charged twice. A default member of a race pays 0.
- Classes add nothing yet (they have no stats), and there are no innate abilities; the term exists in `pFighter` for when they do.

Player and enemy use the same function, so a mage and a fighter of equal `P` are interchangeable from the spawner's point of view. A monster of level `N` has the attributes a player of its race has after `N - 1` level-ups (`attributesAtLevel`, [progression.ts](../../src/mechanics/progression.ts)), and the level solver prices them, so a level buys a monster and a player the same growth.

## 2. Difficulty `D(floor)`

```text
D(floor) = D_0 + growth(floor)
growth(f) = 8 * (f - 1) + 0.4 * (f - 1)^1.3          growth(1) = 0
D_0 = alpha * mean(P of every playable race x allowed class with a starting kit at level 1),  alpha = 1.0
```

([difficulty.ts](../../src/mechanics/power/difficulty.ts).) Growth is roughly linear with a small super-linear bend so late floors scale slightly faster without exploding the balance space: growth is about 8.4 on floor 2, 34 on floor 5, 79 on floor 10, 170 on floor 20.

`D_0` is derived, not authored. A starting character's `P` is its race, its baseline attributes and the `P` of its class loadout, so floor 1 is anchored to the same axis as every other floor and updates when races, classes or weights change. Classes without `startingEquipment` are left out of the mean until they have a kit: they price as the bare race and would pull floor 1 below what the kitted classes start with. `alpha` shifts floor 1 easier (below 1) or harder (above 1) than the average start. The spread `(max - min) / mean` over the starting combinations is the equipower diagnostic; the dev overlay highlights a spread above 20%. On the zero-anchored scale `D_0` is about 20 and the spread about 80 %: starting kits really are that unequal (a warrior carries about 18 P of gear, a mage 7), so the flag reports kit imbalance, not a pricing artifact. `D_0` is computed lazily once after content loads (`getCalibratedD0`, [entity-p.ts](../../src/mechanics/power/entity-p.ts)).

## 3. Range gating

Content opts into availability by extending `Gated` ([range-gating.ts](../../src/mechanics/power/range-gating.ts)): `minD` and `maxD` (inclusive bounds), `spawnWeight` (relative pick weight, default 1) and `themes` (theme ids; an entry without `themes` fits every theme). Races, base types, materials and enchantments are gated. `poolForFloor` returns the entries that pass the bounds and the theme with a positive weight.

- The bounds compare against the **floor number**, not against the power value `D(floor)`; the spice pass compares against the shifted floor.
- Almost no content declares bounds today (the Club is the only one), so what appears at a given depth is decided by the premium allowance (section 4.3), not by gates.
- A monster is gated by its template (race and class), not by its geared `P`. Retiring a race from the pool is a flavor decision made with `maxD`, independent of whether a geared version could reach the target.
- Monster entries in a theme expand into spawn templates ([monster-spawning.ts](../../src/map/generation/population/monster-spawning.ts)); an entry may override `minD`, `maxD`, `themes` and scale the weight with `spawnWeightMul`.

## 4. Population: the per-encounter parity model

Every monster and every loot drop is sized independently to `D(floor)` with jitter; there is no floor-wide budget to divide. A floor is populated in a fixed order ([run-population.ts](../../src/map/generation/population/run-population.ts)):

1. **Monsters**: normal tier, sized at `D(floor)`.
2. **Spice monsters**: a few out-of-depth monsters, sized at `D(floor + SPICE_DEPTH_SHIFT)`, none on floor 1.
3. **Loot**: items given a premium of `LOOT_FACTOR * premiumAllowance(floor)` (section 4.4).
4. **Prefab stamping**: a no-op stub.

### 4.1 Tuning table

All dials live in [encounter-tuning.ts](../../src/mechanics/power/encounter-tuning.ts); a theme may override only the two densities.

| Constant | Value | Meaning |
| --- | --- | --- |
| `MONSTER_DENSITY` | 0.012 | Monsters per eligible `Floor` cell; constant across depth, since depth scales individual power, not crowd size (about 24 on a 60x80 floor) |
| `LOOT_DENSITY` | 0.006 | Loot drops per `Floor` cell; lower because monsters carry gear that drops on death (about 12) |
| `LOOT_FACTOR` | 0.85 | A drop aims its premium at `LOOT_FACTOR * premiumAllowance(floor)`, so found gear lags what monsters carry |
| `VARIANCE` | 0.25 | A monster's gear budget and a loot drop's premium target are `T * (1 + uniform(-0.25, +0.25))` |
| `PREMIUM_PER_FLOOR` | 1.2 | Premium an item may carry per floor beyond the first (section 4.3) |
| `ENCHANT_PRIOR`, `ENHANCE_PRIOR` | 0.25 each | Prior share of picks that are enchanted, and that are enhanced, before the fit to the target |
| `PREMIUM_FIT_SHARPNESS` | 3 | Exponent on the fit when an item spends its premium |
| `EMPTY_SLOT_WEIGHT` | 1 | Weight of a monster slot staying empty, against its base types' `spawnWeight` |
| `SPICE_COUNT_WEIGHTS` | `[0.10, 0.50, 0.30, 0.10]` | Probability of 0, 1, 2 or 3 spice monsters; floor 1 forces 0 |
| `SPICE_DEPTH_SHIFT` | 3 | Spice is gated and sized as if the floor were 3 deeper |
| `RACE_FRACTION` | 0.25 | Share of `D` spent on level-scaled race power; the rest goes to gear. The largest value that keeps every race of the default theme at level 1 on floor 1 (the troll rounds up past 0.264) |
| `MAX_MONSTER_LVL` | 100 | Ceiling on a derived monster level |
| `GROWTH_EPSILON` | 0.01 | Below this `P` growth per level a race counts as zero-growth |

### 4.2 Monsters

For each of `floor(density * eligibleCells)` slots ([`sizeMonster`](../../src/mechanics/power/monster-level.ts)):

1. Weighted-pick a template from the gated pool (a race, classless or with a compatible class; see [Race and class](race-class.md)). Class does not change power today.
2. Solve the level from the **unjittered** `D`: `level` is the integer whose race power (`pBaseRace` plus the priced attributes of `attributesAtLevel`) is nearest `RACE_FRACTION * D`. Race power is near-linear in level, so the solution is closed-form with a check of the neighbouring levels. A zero-growth race, or one already above the share, stays at level 1.
3. `equipBudget = jitter(max(0, D - raceP))`: gear fills the gap between race power and `D`, and `VARIANCE` lands on the gear only, so the level never flickers with the roll. A strong race spawns lightly geared; a weak race spawns heavily geared.

Zero-growth races (the gearless creatures) stay at level 1 and cannot take equipment, so they do not scale with depth: the unspent share is lost.

### 4.3 Item premium and enemy equipment

Depth gates gear through its **premium**, not through per-content bounds. `premium(item) = P(item) - baselineP(base)`, where `baselineP(base)` is the price of the base type, plain, in its cheapest compatible baseline material (`Material.baseline`: cloth, leather, iron; a base with none, such as the club, uses its cheapest compatible material). The floor grants an allowance `premiumAllowance(floor) = PREMIUM_PER_FLOOR * (floor - 1)`: nothing on floor 1, about one enchantment or a `+1` on floor 3, a high-tier material around floor 6. A candidate above the allowance is not generated, and `maxEnhancementForFloor` still caps `+N`.

`generateItem` ([item-gen.ts](../../src/mechanics/power/item-gen.ts)) draws in two stages:

1. **Base type**, by `spawnWeight`, times the fit of its baseline `P` to the slot's target when the caller gives an absolute target (monster gear). Loot gives no target here, so the base is by `spawnWeight` alone.
2. **Material, enhancement and enchantment** for that base, among candidates within the allowance: weight is a prior times `fit(premium to spend, candidate premium) ^ PREMIUM_FIT_SHARPNESS`. The prior is the material's `spawnWeight` times a fixed share per axis: "not enchanted" weighs `1 - ENCHANT_PRIOR` and the allowed enchantments split `ENCHANT_PRIOR`, so adding enchantments does not change how many items are enchanted; enhancement works the same way. An accessory has no intrinsic stats, so it is always enchanted, or not generated while the allowance is 0.

`equipEnemy` ([equip-enemy.ts](../../src/mechanics/power/equip-enemy.ts)) visits the slots in shuffled order. A slot's target is its share of what remains: `remaining * share(slot) / sum of the remaining slots' shares`, where `share(slot)` is the mean over the slot's base types of the baseline `P` plus the premium the base can reach on the floor (`premiumCapacity`). An equal split would give the weapon slot, whose baseline costs several times a glove's, a target below its price. "Nothing" is an outcome of the base stage (`P = 0`, weight `EMPTY_SLOT_WEIGHT`), so a poor target leaves a slot empty instead of buying a full weapon and refunding the overshoot with a negative-premium item. The result is gear drawn by the same generator as floor loot ([Items](items.md#generation)); all gear drops on death. Gearless races skip this step.

Measured over 300 goblins per floor (seeded, [power-distribution.test.ts](../../src/map/generation/population/power-distribution.test.ts)): the mean realized gear stays within 15 % of the mean budget on floors 1, 3, 5 and 10, floor 1 carries no enchanted, enhanced or above-baseline piece and arms at least 90 % of monsters, and at most half of floor-10 gear is enchanted. Deep realization falls short of the budget because the content cannot always reach the target: one enchantment and one `+N` bound a piece's premium.

### 4.4 Loot

Per drop, pick a weighted entry of the theme's loot table. A `material` entry runs the item generator with a **premium** target `LOOT_FACTOR * premiumAllowance(floor)` jittered by `VARIANCE`, never an entity-sized `P`: floor 1 drops plain baseline items. A `template` entry places a fixed item (a potion) and ignores `P`. Placement falls back from a variant-keyed role (lava, chasm) to the plain role when the floor has no such cells.

## 5. Dev overlay

The `b` key toggles the floating `power-budget` panel in DEV builds only; it is tree-shaken from production through `import.meta.env.DEV`. It is closed by default. Open it during playtesting to spot mispriced content and starting-balance drift. It shows:

- **Calibration:** `D₀` and the min, mean and max `P` over every playable race and class combination; a spread above 20 % is highlighted.
- **Floor:** `D(floor)` and `P(player)`.
- **Realized:** the summed `P` and count of the enemies and loot actually on the floor, against the budget (a large `Δ` means mispriced content).

The computation is in `src/mechanics/power/entity-p.ts`; the per-turn snapshot is built in `src/ui/ui-sync-listener.ts`.

## 6. Open problems

- **Measurement.** Attribute weights ignore what an attribute does (WIL has no combat reader, INT only drives MP), CON's per-level HP is outside `P`, and a sum cannot see that combat multiplies offense by defense. See [research/power-measurement.md](../research/power-measurement.md).
- **Encounter locality.** Each monster is sized at the player's own power and placed alone; fights read as trivial 1v1s. The likely main cause is that the player's level outgrows `D(floor)`, and groups are not priced faster than the sum of their members. There is no elite/boss path (`eliteOrBoss`, `packSize` on spawn templates are reserved, no behavior). See [research/encounter-locality.md](../research/encounter-locality.md); dens are tracked in [backlog](../backlog.md).
- **Hazards.** Traps are not built; the realized-power hazard total is always 0.
