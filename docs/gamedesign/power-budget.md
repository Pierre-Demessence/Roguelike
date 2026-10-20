# Power budget

One number, `P`, measures how strong an entity or an item is. A second number, `D(floor)`, is the `P` a typical monster on that floor is sized to. Because both live on the same axis, spawning a monster, rolling a loot drop, equipping an enemy and checking starting-class balance are the same arithmetic. The math is in [src/mechanics/power/](../../src/mechanics/power/); the population layer that spends it is in [src/map/generation/population/](../../src/map/generation/population/) (see [Map generation](../technical/map-generation.md)).

`D` depends on the floor number and nothing else: the game does not scale to the player's live power.

## 1. The power function `P`

`P` is a real number; higher is stronger. It is additive by construction (weighted sums of stats). Combat is not: damage, hit chance and HP compound, so equal `P` is not equal strength. Where `P` and fight strength diverge is in [research/power-measurement.md](../research/power-measurement.md).

### 1.1 Stat weights

[weights.ts](../../src/mechanics/power/weights.ts) is the only place power is tuned. The `P` of anything is the sum of `weight * stat` over its stats, so a new material with `+3 AC / -1 EV` is priced correctly with no extra bookkeeping.

| Group | Weights |
| --- | --- |
| Combat attributes (STR, DEX, CON, INT, WIL, AGI) | 1.0 each, so no build is privileged |
| Utility attributes (PER, LCK) | 0.4 each |
| Weapon | damage dice 4, damage sides 1, damage bonus 2, crit multiplier 2, accuracy 0.5, crit chance 0.2, armor penetration flat 1 and fraction 5 (a `0..1` value, so 0.05 per percent point), block bypass 0.05 |
| Armor | AC 1.5, EV 1.5 |
| Shield | block value 1, blocks per turn 1, block chance 0.05 |
| Item weight | 0 (encumbrance already prices it in play) |
| Race | base HP 0.2, HP regen 4, base MP 0.15, MP regen 3, HP growth 1, MP growth 0.8 |

All weights are positive and linear. Negative `P` comes from negative stat values or a negative `powerModifier`. The magnitudes are placeholders to tune from playtests; the shape (which stats are priced, their relative scale) is what the code relies on.

### 1.2 `powerModifier`

Properties that are not stat arithmetic (a Troll's extra regeneration, an enchantment's drawback) add an explicit `powerModifier`, summed beside the stat-derived total:

```text
P(thing) = P_stats(thing.stats) + thing.powerModifier
```

Base types, materials, races and enchantments all accept it; it defaults to 0. Today only `Bulky` (-1) sets one. Reaching for it on many entries means the weight table is missing a stat.

### 1.3 Items

A candidate item's power is the sum of three terms ([p.ts](../../src/mechanics/power/p.ts)): the base type and material together (`pBaseTypeMaterial`), the stats its `+N` enhancement adds (`pEnhancement`), and each enchantment (`pEnchantment`). Enhancement has no formula of its own; its added stats are priced by the same weights. A live item entity is priced from its actual stats plus the attribute bonuses and `powerModifier` of its enchantments (their stat changes are already in the item's stats). See [Items](items.md) for how the axes compose.

### 1.4 Entities

```text
P(entity) = P_base(race, level) + P_attrs_delta(entity, race) + sum(P(item) for equipped items)
```

- `P_base(race, level)` prices the racial identity: base HP and MP, regeneration, per-level growth times `level - 1`, the race's baseline attributes, and the race `powerModifier`.
- `P_attrs_delta` prices only the deviation of the entity's attributes from the race baseline, so an attribute is never charged twice. A default member of a race pays 0.
- Classes add nothing yet (they have no stats), and there are no innate abilities; the term exists in `pFighter` for when they do.

Player and enemy use the same function, so a `P = 200` mage and a `P = 200` fighter are interchangeable from the spawner's point of view.

## 2. Difficulty `D(floor)`

```text
D(floor) = D_0 + growth(floor)
growth(f) = 8 * (f - 1) + 0.4 * (f - 1)^1.3          growth(1) = 0
D_0 = alpha * mean(P of every playable race x allowed class at level 1),  alpha = 1.0
```

([difficulty.ts](../../src/mechanics/power/difficulty.ts).) Growth is roughly linear with a small super-linear bend so late floors scale slightly faster without exploding the balance space: growth is about 8.4 on floor 2, 34 on floor 5, 79 on floor 10, 170 on floor 20.

`D_0` is derived, not authored. A starting character's `P` is its race, its baseline attributes and the `P` of its class loadout, so floor 1 is anchored to the same axis as every other floor and updates when races, classes or weights change. `alpha` shifts floor 1 easier (below 1) or harder (above 1) than the average start. The spread `(max - min) / mean` over the starting combinations is the equipower diagnostic; the dev overlay highlights a spread above 20%. `D_0` is computed lazily once after content loads (`getCalibratedD0`, [entity-p.ts](../../src/mechanics/power/entity-p.ts)).

## 3. Range gating

Content opts into availability by extending `Gated` ([range-gating.ts](../../src/mechanics/power/range-gating.ts)): `minD` and `maxD` (inclusive bounds), `spawnWeight` (relative pick weight, default 1) and `themes` (theme ids; an entry without `themes` fits every theme). Races, base types, materials and enchantments are gated. `poolForFloor` returns the entries that pass the bounds and the theme with a positive weight.

- The bounds compare against the **floor number**, not against the power value `D(floor)`; the spice pass compares against the shifted floor.
- Almost no content declares bounds today (the Club is the only one), so what appears at a given depth is decided by how well a candidate's `P` fits the target, not by gates. The consequence is under [Open problems](#6-open-problems).
- A monster is gated by its template (race and class), not by its geared `P`. Retiring a race from the pool is a flavor decision made with `maxD`, independent of whether a geared version could reach the target.
- Monster entries in a theme expand into spawn templates ([monster-spawning.ts](../../src/map/generation/population/monster-spawning.ts)); an entry may override `minD`, `maxD`, `themes` and scale the weight with `spawnWeightMul`.

## 4. Population: the per-encounter parity model

Every monster and every loot drop is sized independently to `D(floor)` with jitter; there is no floor-wide budget to divide. A floor is populated in a fixed order ([run-population.ts](../../src/map/generation/population/run-population.ts)):

1. **Monsters**: normal tier, sized at `D(floor)`.
2. **Spice monsters**: a few out-of-depth monsters, sized at `D(floor + SPICE_DEPTH_SHIFT)`, none on floor 1.
3. **Loot**: items sized at `D(floor) * LOOT_FACTOR`.
4. **Prefab stamping**: a no-op stub.

### 4.1 Tuning table

All dials live in [encounter-tuning.ts](../../src/mechanics/power/encounter-tuning.ts); a theme may override only the two densities.

| Constant | Value | Meaning |
| --- | --- | --- |
| `MONSTER_DENSITY` | 0.012 | Monsters per eligible `Floor` cell; constant across depth, since depth scales individual power, not crowd size (about 24 on a 60x80 floor) |
| `LOOT_DENSITY` | 0.006 | Loot drops per `Floor` cell; lower because monsters carry gear that drops on death (about 12) |
| `LOOT_FACTOR` | 0.85 | Loot target is `D * LOOT_FACTOR`, so found gear lags same-floor enemies and drops are not all best-in-slot |
| `VARIANCE` | 0.25 | Every target is `T * (1 + uniform(-0.25, +0.25))` |
| `SPICE_COUNT_WEIGHTS` | `[0.10, 0.50, 0.30, 0.10]` | Probability of 0, 1, 2 or 3 spice monsters; floor 1 forces 0 |
| `SPICE_DEPTH_SHIFT` | 3 | Spice is gated and sized as if the floor were 3 deeper |
| `RACE_FRACTION` | 0.5 | Share of a monster's target spent on level-scaled race power; the rest goes to gear |
| `MAX_MONSTER_LVL` | 100 | Ceiling on a derived monster level |
| `GROWTH_EPSILON` | 0.01 | Below this `P` growth per level a race counts as zero-growth |

### 4.2 Monsters

For each of `floor(density * eligibleCells)` slots:

1. Weighted-pick a template from the gated pool (a race, classless or with a compatible class; see [Race and class](race-class.md)). Class does not change power today.
2. `targetP = D(floor) * (1 +/- VARIANCE)`.
3. Solve the level: `level` is the integer whose race power `pBaseRace(race, level)` is nearest `RACE_FRACTION * targetP`. Race power is linear in level, so the solution is closed-form ([monster-level.ts](../../src/mechanics/power/monster-level.ts)). A zero-growth race, or one already above the share, stays at level 1.
4. `equipBudget = max(0, targetP - raceP)`: gear fills the gap between race power and target. A strong race spawns lightly geared; a weak race spawns heavily geared.

Zero-growth races (the gearless creatures) stay at level 1 and cannot take equipment, so they do not scale with depth: the unspent share is lost.

### 4.3 Enemy equipment

`equipEnemy` ([equip-enemy.ts](../../src/mechanics/power/equip-enemy.ts)) shuffles the slots and, for each, asks the item generator for a piece whose power is near `remaining / slotsLeft`, then subtracts what it picked. A slot with no legal item is skipped and its share rolls to the next. Gear is the same generator output as floor loot ([Items](items.md#generation)), so enemy gear and drops obey the same rules, and all gear drops on death. Gearless races skip this step.

### 4.4 Loot

Per drop, pick a weighted entry of the theme's loot table. A `material` entry runs the item generator at `D(floor) * LOOT_FACTOR * (1 +/- VARIANCE)`; a `template` entry places a fixed item (a potion) and ignores `P`. Placement falls back from a variant-keyed role (lava, chasm) to the plain role when the floor has no such cells.

## 5. Dev overlay

The `b` key toggles the floating `power-budget` panel in DEV builds only; it is tree-shaken from production through `import.meta.env.DEV`. It is closed by default. Open it during playtesting to spot mispriced content and starting-balance drift. It shows:

- **Calibration:** `D₀` and the min, mean and max `P` over every playable race and class combination; a spread above 20 % is highlighted.
- **Floor:** `D(floor)` and `P(player)`.
- **Realized:** the summed `P` and count of the enemies and loot actually on the floor, against the budget (a large `Δ` means mispriced content).

The computation is in `src/mechanics/power/entity-p.ts`; the per-turn snapshot is built in `src/ui/ui-sync-listener.ts`.

## 6. Open problems

- **Measurement.** About 80 % of an entity's `P` is the all-10 attribute baseline, which has no combat effect, so the ratio dials (`VARIANCE`, `RACE_FRACTION`, `LOOT_FACTOR`, `alpha`) multiply a constant. Weapon dice, attribute usage, HP and per-level growth are also mispriced. See [research/power-measurement.md](../research/power-measurement.md).
- **Encounter locality.** Each monster is sized at the player's own power and placed alone; fights read as trivial 1v1s. The likely main cause is that the player's level outgrows `D(floor)`, and groups are not priced faster than the sum of their members. There is no elite/boss path (`eliteOrBoss`, `packSize` on spawn templates are reserved, no behavior). See [research/encounter-locality.md](../research/encounter-locality.md); dens are tracked in [backlog](../backlog.md).
- **Early-game over-gearing.** Floor-1 monsters and loot carry high-tier materials, enchantments and enhancements: loot targets an entity-sized `P` for one item, the candidate count favours enchanted combinations, material costs are below the jitter, and slots cannot stay empty. See [research/early-game-overgear.md](../research/early-game-overgear.md).
- **Hazards.** Traps are not built; the realized-power hazard total is always 0.
