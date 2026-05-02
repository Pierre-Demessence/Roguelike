# Monster level from power budget

**Status**: planning
**Owner**: pierre
**Related**: `docs/plans/done/encounter-power-budget.md` (per-encounter parity model)

## Problem

In the current encounter-power model, every monster is spawned with
`Fighter.level = 1` regardless of floor depth. The full per-encounter
power budget (`targetP = D(depth) ± VARIANCE`) is absorbed entirely by
equipment via `equipBudget = max(0, targetP - pBaseRace(race, 1))`.

Consequence: on floor 99 monsters are still nominally level 1 with
floor-1 HP/MP pools — they just hit harder and have better armor. They
feel like glass cannons by accident, not by design.

`pBaseRace(race, level)` already scales linearly with level
(`hpGrowth × W × (level - 1) + mpGrowth × W × (level - 1)`), so leveling
a monster increases its power, leaving less budget for gear. The split
is the new design lever.

## Design — derive level from a race-share of target P

Given a chosen race and `targetP`:

1. Split the target between race and gear:
   ```
   raceTargetP = RACE_FRACTION × targetP
   gearTargetP = (1 - RACE_FRACTION) × targetP
   ```
2. Solve closed-form for the integer `level` that makes
   `pBaseRace(race, level)` closest to `raceTargetP`:
   ```
   baseP   = pBaseRace(race, 1)
   growthP = pBaseRace(race, 2) - baseP
   level   = 1 + round((raceTargetP - baseP) / growthP)   // when growthP > 0
   level   = clamp(level, 1, MAX_LEVEL)
   ```
3. Compute the actual race power and let gear absorb the residual:
   ```
   actualRaceP = pBaseRace(race, level)
   equipBudget = max(0, targetP - actualRaceP)
   ```
4. Fallback for zero-growth races (`growthP ≈ 0`): keep `level = 1`,
   fold the would-be race budget into `equipBudget` (no special branch
   needed — the formula above naturally yields `equipBudget = targetP - baseP`
   when `level = 1`). Apply when `growthP < EPSILON`.

### Tuning constants (proposed defaults in `encounter-tuning.ts`)

| Constant         | Default | Notes                                                   |
| ---------------- | ------- | ------------------------------------------------------- |
| `RACE_FRACTION`  | 0.5     | 50/50 split between intrinsic stats and gear            |
| `MAX_MONSTER_LVL`| 100     | Hard ceiling; deep floors can't push monsters past this |
| `GROWTH_EPSILON` | 0.01    | Below this, treat race as zero-growth (no level-up)     |

`RACE_FRACTION` is the main design knob — lower → gear-heavier mobs,
higher → stat-heavier mobs. Spice monsters use the same fraction but
with shifted depth, so they naturally end up at higher level.

## Tasks

- [x] **P1.1** Add `RACE_FRACTION`, `MAX_MONSTER_LVL`, `GROWTH_EPSILON`
  to `src/mechanics/power/encounter-tuning.ts` with JSDoc.
- [x] **P1.2** Add unit tests in `encounter-tuning.test.ts` for the new
  constants (smoke check + bounds).
- [x] **P2.1** Add helper `solveMonsterLevel(race, raceTargetP)` in a
  new `src/mechanics/power/monster-level.ts`. Closed-form, returns
  `{ level, actualRaceP }`. Handles zero-growth via early return.
- [x] **P2.2** Unit tests for `solveMonsterLevel`:
  - Linear race (positive growth) hits target ±½ × growthP.
  - Zero-growth race always returns `level = 1`.
  - Negative residual (race already too strong for target) returns `level = 1`.
  - Clamps to `MAX_MONSTER_LVL`.
  - Deterministic (no RNG used).
- [x] **P3.1** In `monster-spawning.ts` `spawnOneMonster`, after picking
  the template:
  - Compute `raceTargetP = RACE_FRACTION × targetP`.
  - Call `solveMonsterLevel(race, raceTargetP)` → `{ level, actualRaceP }`.
  - Pass `level` into `creature({...})` builder input.
  - Compute `equipBudget = max(0, targetP - actualRaceP)`.
- [x] **P3.2** Same change in `spice-monsters.ts` (uses shifted-depth
  targetP but same race/gear split).
- [x] **P3.3** Verify `creature()` builder threading: `level` is already
  consumed for `Fighter.level`, `maxHp`, `maxMp` — no builder change
  needed.
- [x] **P4.1** Update `default-monsters.test.ts`: assert that on floor
  ≥ N, sampled monsters have `Fighter.level > 1`.
- [x] **P4.2** Update `spice-monsters.test.ts`: assert spice monsters
  level ≥ default monsters at the same floor.
- [ ] **P4.3** Add a focused test on `monster-spawning.ts` that verifies
  `pFighter(spawnedMonster) ≈ targetP ± VARIANCE` (parity preserved end
  to end). _Deferred — equipment roller does not always saturate
  `equipBudget` (under-fills slots when budget is small or no template
  fits). Loose end-to-end parity is implicitly covered by the level
  scaling tests; a strict bound would be flaky._
- [x] **P5.1** Update `docs/technical/population.md` § per-encounter
  parity to describe the race/gear split and level derivation.
- [x] **P5.2** Update `docs/agent/README.md` if monster-spawning section
  references "all monsters spawn at level 1".
- [x] **P6.1** `npx tsc --noEmit` clean.
- [x] **P6.2** `npm run lint` clean.
- [x] **P6.3** `npm test` green.
- [x] **P6.4** Peer review pass (LGTM).
- [x] **P6.5** Move plan to `docs/plans/done/` in the final commit.

## Out of scope

- Changing the `D(depth)` curve.
- Per-race `RACE_FRACTION` overrides (could come later as
  `race.powerSplit?: number`).
- Min/max level constraints per race (future Gated extension).
- Re-balancing existing race growth rates.
