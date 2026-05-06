# Research — Encounter-parity power budget

> **Status:** Research / brainstorm. Pre-plan. Will be promoted to a `docs/plans/` doc once the model is locked.
>
> **Last updated:** 2026-05-02
> **Owner:** Pierre

---

## 1. Problem with the current model

The Layer 5 population system that just landed (`6eb9b25` → `137cc85`) uses a **resource-attrition** budget:

1. Compute floor difficulty `D` from depth.
2. Split `D` into sub-budgets via `subBudgets(D) → { enemy, loot, stash }`.
3. **Bin-pack** templates into each sub-budget: pick a template, subtract its `P + equipBudget` from the pool, repeat until the pool is exhausted.

This shape is built for **horde-combat games** (shooters, vampire-survivors), where the player engages many enemies simultaneously and the floor *as a whole* is one continuous fight. Roguelikes don't play that way: the player engages **one or two enemies at a time** because grids and corridors enforce serialization.

The model therefore produces two pathological outcomes:

- **Atomization.** Many extremely weak enemies, each individually trivial. Player walks through the floor unchallenged.
- **Starvation.** With equipment overhead, a single mid-tier monster eats the whole budget; floor has 1–2 enemies and they're both weak (because the budget shrinks as it's spent).

Both failure modes get *worse* as depth scales — at D=100, the budget is bigger but it splits into either "30 trivial enemies" or "2 mediocre ones", never "the right number of fair fights".

The classical roguelike model (DCSS, Brogue, ToME, NetHack) is **per-encounter parity**: floor depth is the target *individual* power; count is a separate, independent dial.

---

## 2. Proposed model — encounter parity

### 2.1 Single floor target `T`

Replace `subBudgets(D) → { enemy, loot, stash }` with a single scalar:

```
T(depth) = pPlayerBand(depth)
```

`T` is "what an even fight feels like at this depth". The current `D` curve already ramps from "easier than even" at depth 1 to "balanced for max-level character" at the deep end — **trust the curve**, no separate floor-1 ramp factor on top.

### 2.2 Decouple count from total power

Instead of "spend the budget and stop":

- **Monster count** = `monsterDensity × eligibleFloorCells`. Density is **constant across depth** — depth scales individual power, not crowd size.
- **Loot count** = `lootDensity × eligibleFloorCells`. Density is **lower than monster density** because monsters already carry equipment that drops on death.
- **Each entity is rolled with target ≈ T**, with jitter (see §2.4).

This is closer to how floors actually play: every fight is roughly fair regardless of where on the floor it happens.

### 2.3 Loot lags enemy power

To preserve a progression "treadmill" (so found loot feels like an upgrade rather than a side-grade):

```
lootTargetP = T × lootFactor       // lootFactor < 1, e.g. 0.80–0.90
```

Without this, the player's gear matches every monster's gear and the difficulty curve goes flat.

### 2.4 Variance — global jitter

Single tunable controls power spread for monsters, loot, and (future) hazards:

```
variance = 0.30                    // ±30%
rolledP = T × (1 + uniform(-variance, +variance))
```

Variance gives the floor texture — some easy enemies, some hard ones, some shoddy gear, some surprisingly good drops. Without it the floor is monotone.

### 2.5 Spice monsters — separate pass, separate count

OOD ("out of depth") spice monsters are **not** rolled into the main pool with low probability. They're a **second populator pass** with its own count:

```
normalCount = density × cells         // ~25 on a typical floor
spiceCount  = clamp(uniform(1, 3), 0, 5)   // floor-independent, small
spiceTargetP = T + spiceBoost              // e.g. T × 1.5, or T at depth+3
```

Why a separate pass:

- Pure RNG injection into the main pool means some floors get zero spice and others get six. Predictable count is better game feel.
- Spice monsters often want different placement rules (not adjacent to spawn, prefer dead-end rooms, etc.) — easier to express as a distinct pass.
- Keeps the data model honest: spice is a different *role*, not a roll modifier.

---

## 3. Side-by-side

| Concern              | Current model (`subBudgets` + bin-pack) | Proposed model (encounter parity) |
| -------------------- | --------------------------------------- | --------------------------------- |
| Floor power dial     | Total floor budget = `D × shareEnemy`   | Per-entity target = `T(D)`        |
| Monster count        | Determined by budget exhaustion         | `density × cells`, constant w/ depth |
| Loot count           | Determined by budget exhaustion         | `density × cells`, < monsterDensity |
| Variance             | None — every monster sized to fit       | `±variance` jitter on every roll  |
| OOD enemies          | Not modeled                             | Separate pass, own count          |
| Loot/enemy treadmill | Coincidental                            | Explicit `lootFactor < 1`         |
| Failure modes        | Atomization / starvation                | None known; tuning-only           |

---

## 4. What the engine already has (good news)

- Per-monster `equipBudget` already supported by `equipMonster`. Stays. Becomes "fraction of `T` that comes from gear", e.g. `equipFraction = 0.5` means a goblin with `pBaseRace = 10` on a `T = 50` floor gets `40` worth of gear to be on-target.
- `default_loot` already uses a density pattern. Just rename `loot_budget / count → targetP` and apply jitter + `lootFactor`.
- Race/template gating (`minD`, `maxD`, `themes`, `spawnWeight`) is independent of the budget mechanic — keeps working as-is.
- `placement` specs (`{ role, variant }`) keep working.

The change is **mostly internal to `default_monsters` and `default_loot`** — public types and theme tables don't need to change much (drop `subBudgets`, add density fields to themes).

---

## 5. Outstanding tensions / open questions

These are decisions to make before promoting this to a plan:

1. **Total floor "load" still needs calibration.** If density is too high, even fair individual fights add up to a brutal floor through attrition. What's the right density baseline?
   - Reference points: DCSS ~25 monsters per typical level; Brogue ~20; ToME ~15–30 depending on zone.
   - Proposal: `monsterDensity = 0.012` (roughly 24 monsters on a 60×80 ≈ 2000-cell floor at 50% walkable).

2. **`lootFactor` value.** 0.85 is a guess.
   - Too high → progression feels slow/flat.
   - Too low → player is permanently underleveled.
   - Proposal: 0.85 baseline; expose as a tuning constant, revisit after playtesting.

3. **`variance` value.** 0.30 (±30%) is a guess.
   - Too low → monotone floor.
   - Too high → "wtf this trash mob killed me" / "wtf this elite was free XP".
   - Proposal: 0.25 baseline; expose as tuning constant.

4. **Spice monster boost.** `T × 1.5` vs "roll as if depth+3"? The latter is more diegetic (it's *literally* a deeper-floor enemy showing up early); the former is mechanically simpler. Proposal: depth-shift (`T(depth + spiceDepthShift)` with `spiceDepthShift = 2..4`).

5. **Spice count distribution.** Hard `uniform(1, 3)`? Or weighted (`P(0) = 0.1, P(1) = 0.5, P(2) = 0.3, P(3) = 0.1`)? Proposal: weighted, with floor-1 having `P(0) = 1` (no spice on the tutorial floor).

6. **Equipment budget fraction.** What share of `T` should come from gear vs base race?
   - Too high → kill enemy = jackpot loot, monsters feel like loot piñatas.
   - Too low → enemies look samey because gear barely varies.
   - Proposal: `equipFraction = 0.5` baseline; vary per race (heavily-armored races higher, animal/wild races lower).

7. **Density per theme?** Should volcanic have more or fewer monsters than stone-dungeon? Proposal: per-theme override on the same constant.

8. **Pack handling — defer but shape the data.** A pack of 3 goblins is a single "encounter" worth `T`, realized as `3 × (0.4 T)` not `3 × T`. Defer the placement code, but **add `packSize` to the spawn template now** (default `1`) so we don't refactor again later.

9. **Milestone floors.** Boss floor / shop floor / vault floor — content-side, but the engine should support `theme.milestone: 'boss' | 'shop' | 'normal'` as a first-class field. Defer the content; reserve the field.

---

## 6. Other dungeon-gen issues worth raising while we're here

These are out of scope for this research but should be tracked:

- **A. No encounter design.** Monsters spray uniformly across walkable cells. Real roguelikes have set-piece rooms (treasure room with guards, sleeping packs in vaults). Belongs to `prefab_stamp` once it's real.
- **B. Loot is uniform spray.** Should cluster in "treasure rooms" (rooms rolling double density). Trivial change once `default_loot` knows about rooms.
- **C. No regional tagging within a floor.** Volcanic could put fire monsters near lava and normals elsewhere. The `placement.role/variant` hook is wired but unused.
- **D. No 2-tier elite/normal split.** Adding a 90% normals at `T` / 10% elites at `1.5 T` distinction inside the *normal* pass (separate from spice) would give the floor more texture.
- **E. Equipment-as-loot leak audit.** With `equipFraction = 0.5` and density-based loot, is the player's effective loot rate 2× what we think it is? Needs measurement.

---

## 7. Proposed scope split (when this becomes a plan)

**Now (one focused commit):**
1. Drop `subBudgets(D)` and the bin-pack consume model in `spawnEnemiesForFloor`.
2. Add `monsterDensity`, `lootDensity` to theme definitions; remove enemy-count-from-budget code paths.
3. Roll each entity with `T(D)` + jitter; apply `lootFactor` to loot.
4. Add `variance`, `lootFactor`, `equipFraction` as named constants (tunable, not magic numbers).
5. Add `packSize` (default 1) and `theme.milestone` (default 'normal') to the data model — no behavior yet.

**Soon (follow-up commits):**
6. Spice-monster pass (`default_monster_spice`?) with own count distribution.
7. Per-race / per-theme density overrides where the simple constants don't suffice.
8. Loot clustering in rooms (issue B above).

**Deferred (waiting on other systems):**
9. Pack placement (waiting on encounter-design conventions).
10. Encounter prefabs (waiting on real `prefab_stamp` system).
11. Regional tagging (waiting on theme region metadata).
12. Elite/normal 2-tier split (low priority; orthogonal).

---

## 8. Next step

Lock the open questions in §5 (numerical baselines + Q4/Q5 shape choices), then promote this doc into `docs/plans/encounter-power-budget.md` with a real implementation checklist.

Until then: keep the current Layer 5 system as-is. It works; it's just calibrated for the wrong combat shape.
