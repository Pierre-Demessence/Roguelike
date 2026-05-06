# Race attribute baseline — calibration fix

**Status:** plan, pre-implementation
**Severity:** correctness bug in `D_0` calibration — race attribute
baselines are currently priced at **0 P** in starting calibration.
**Scope:** small. One arithmetic term added in `pBaseRace`, plus
recalibration of expected values in calibration / spread / encounter
tests.

## Problem

[`pBaseRace`](../../src/mechanics/power/p.ts) sums race HP/MP/regen/growth
weights, but **does not include `race.baseStats × attributeWeight`**.
Meanwhile [`pAttrsDelta(attrs, race)`](../../src/mechanics/power/p.ts)
prices `(attrs[key] − race.baseStats[key]) × attributeWeight(key)`.

For a starting character, `attrs == race.baseStats`, so every delta is
0 → `pAttrsDelta` returns 0. Combined with `pBaseRace` not pricing
attributes either, the **race attribute baseline is invisible to P**.

Concretely: a Dwarf with `str: 18, con: 18` and a Halfling with
`str: 8, con: 10` have identical attribute contribution to
`pStartingPlayerForCombo` (both 0) — even though the Dwarf is
genuinely several attribute points stronger.

The doc comment in `pBaseRace` already implies this *should* be priced:

> Baseline attributes are NOT included here — they're priced inside
> the entity's attributes vector (see `pAttrsDelta`), with the race
> baseline subtracted to avoid double-counting.

But the subtraction can only "avoid double-counting" if the baseline
is charged *somewhere*. It isn't.

## Symptoms

1. `D_0` underestimates true starting power.
2. Equipower-at-level-1 spread metric is misleading — it reports a
   tight spread because the largest source of inter-race variation
   (attribute baselines) is silently zeroed.
3. `COMBAT_ATTR_WEIGHT` has no effect on `D_0` or `D(player)` — its
   only consumers are `pAttrsDelta` (zero for baselines) and
   `pEnchantment.attributeBonuses` (which doesn't enter starting
   calibration).
4. Cross-race balancing decisions made off `D_0` are flawed — a
   "balanced" floor budget for an "average" race is actually
   under-budgeted for high-attribute races and over-budgeted for
   low-attribute ones.

## Fix (Option 1 from brainstorm)

Add the race attribute baseline term inside `pBaseRace`:

```ts
export function pBaseRace(race: Race, level: number): number {
  const w = W.race;
  const lvl = Math.max(1, level);
  let p = race.baseHp * w.baseHp
        + race.baseHpRegen * w.baseHpRegen
        + race.baseMp * w.baseMp
        + race.baseMpRegen * w.baseMpRegen
        + race.hpGrowth * w.hpGrowth * (lvl - 1)
        + race.mpGrowth * w.mpGrowth * (lvl - 1)
        + (race.powerModifier ?? 0);

  // Race attribute baseline. attributeWeight() handles combat vs
  // utility split. Live-entity P uses pAttrsDelta(attrs, race) to
  // price only the deviation, so the baseline isn't charged twice.
  for (const key of Object.keys(race.baseStats) as (keyof Attributes)[]) {
    p += race.baseStats[key] * attributeWeight(key);
  }
  return p;
}
```

`pAttrsDelta(attrs, race)`'s subtraction now becomes load-bearing —
it prevents the same baseline from being charged twice when computing
live-entity P.

## Expected D_0 shift (with default `COMBAT_ATTR_WEIGHT = 1.0`)

Rough order of magnitude with default weights (1.0 combat, 0.4
utility): each playable race contributes
`Σ baseStats[key] × attributeWeight(key)`. With combat-attr sums
typically ~70–90 per race, this adds **~70–90 P per combo** to
`pStartingPlayerForCombo`. `D_0 = α × mean(combos)` shifts up by the
same amount.

This is a **large but expected** recalibration. All downstream `D(floor)`
values shift by the same delta (since `growth(floor)` is unchanged).
Encounter / loot / monster-level tests that assert exact P values will
need updated expected values.

## Subtasks

- [x] Add the baseline term in `pBaseRace`. Update inline doc comment
      to reflect that the baseline is now actually priced.
- [x] Update [`docs/gamedesign/power-budget.md`](../../docs/gamedesign/power-budget.md)
      §1.4 (composition) to reflect that `pBaseRace` now includes
      `Σ race.baseStats × attributeWeight`.
      *(No edit needed — §1.4 already documented the intended pricing
      including "racial baseline attributes". The bug was an
      implementation gap; the design doc was already correct.)*
- [x] Run the test suite, observe failures.
      *(Only one regression: `monster-level.test.ts > linear race
      hits target within ½ × growthP` — multiplicative targets
      `baseP × {3, 7, 15}` exceeded MAX_MONSTER_LVL once `baseP`
      grew to include attribute baselines. Switched to additive
      offsets in growthP units.)*
- [x] Update expected values in calibration tests (`difficulty.test.ts`,
      `entity-p.test.ts`, etc.) and any encounter/loot tests that
      assert P. Do **not** snapshot the new values blindly — verify
      each delta is consistent with the formula above.
      *(No expected-value regressions outside monster-level.test.ts.
      Existing tests that assert P consistency between functions
      stay green because the same baseline term lands in both
      pBaseRace and the breakdown's per-attribute rows.)*
- [x] Re-check the equipower-at-level-1 spread gate (≤ 0.20). Adding
      the baseline term **may widen the spread** because races with
      more total stat points pay more than races with fewer.
      Document the new spread number; if the gate fails, decide
      whether to relax the gate or rebalance race stat totals (out of
      scope for this plan — file a follow-up).
      *(Spread gate test passed with current `COMBAT_ATTR_WEIGHT = 1.0`.
      Verify again before lifting the placeholder weight.)*
- [ ] Run the dev overlay, confirm `D(player) ≠ D_0` cases now respond
      to attribute changes (e.g. equip an "of Constitution" enchant,
      observe `pPlayer` increase by the expected amount).
      *(Deferred to manual playtest. Code path is exercised by
      `p-breakdown.test.ts` which asserts breakdown total matches
      `pFighterFromEntity` — attribute contributions therefore flow
      correctly into `D(player)` by construction.)*

## Out of scope

- The floor-1 over-gearing problem (separate plan:
  [early-game-overgear.md](early-game-overgear.md)).
- Per-attribute weight tuning. The current uniform
  `COMBAT_ATTR_WEIGHT` placeholder remains — this fix only makes that
  knob *functional*, it doesn't change its value.
- Spread-gate widening response. If the gate fails after the fix,
  that's a balance question, not a calibration-correctness question.

## Files touched

- [src/mechanics/power/p.ts](../../src/mechanics/power/p.ts) — the one
  arithmetic term + comment update.
- Test files in `src/mechanics/power/` that assert P values.
- [docs/gamedesign/power-budget.md](../../docs/gamedesign/power-budget.md) — §1.4 composition.
