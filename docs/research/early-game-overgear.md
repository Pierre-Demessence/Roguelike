# Early-game over-gearing — research & options

**Status:** research / pre-implementation
**Symptom:** Floor 1 monsters and floor loot routinely roll high-tier
materials (Mithril, Steel, Gold), enchantments ("of Perception",
"of Constitution", "of Luck"), and `+1` enhancements. A vanilla
Goblin on floor 1 has been seen with: *Gold Ring of Constitution,
Mithril Dagger +1 of Perception, Gold Armor +1 of Dexterity, Hide
Boots of Luck*. This is qualitatively wrong for floor 1 — early
floors should look like wood/iron, no enchantments, no enhancements.

## Constraint (from product owner)

Avoid adding per-content depth gates ("this material can only appear
after depth X"). Two reasons:

1. It's manual, repetitive work that scales with content.
2. It defeats the purpose of the **power-budget system**, where
   materials, enchantments, and enhancements are supposed to be
   gated *implicitly by their P cost vs the floor's P budget*.

The fix should sit in the picker / budget shape, not in per-item
metadata.

---

## Pipeline trace (how a floor-1 goblin gets mithril)

### 1. Floor target power

[src/mechanics/power/encounter-tuning.ts](../../src/mechanics/power/encounter-tuning.ts) +
[src/mechanics/power/difficulty.ts](../../src/mechanics/power/difficulty.ts#L53-L80):

```
targetP = D(depth) × (1 ± VARIANCE)        VARIANCE = 0.25
```

`D(1)` is calibrated to roughly the **full P of a level-1 player**
(via `calibrateD0`). It is *not* a small fraction of player power. So
floor-1 encounters carry a large budget by design.

### 2. Encounter → race level → gear residual

[src/map/generation/population/default-monsters.ts:75-95](../../src/map/generation/population/default-monsters.ts):

```ts
const targetP = jitter(D(depth), rng);
const { actualRaceP, level } = solveMonsterLevel(race, RACE_FRACTION * targetP);
const equipBudget = Math.max(0, targetP - actualRaceP);
```

`RACE_FRACTION = 0.5` → half the budget is allocated to race (level),
the other half to gear. With low-growthP races (e.g. goblin) the
solver pins level to 1 and the *full* `targetP − pBaseRace(goblin, 1)`
(i.e. nearly the entire budget) flows into `equipBudget`.

### 3. Gear residual → per-slot picks

[src/mechanics/power/equip-enemy.ts:65-125](../../src/mechanics/power/equip-enemy.ts):

```ts
allowedSlots = ALL_SLOTS                    // no race/role restriction yet
for slot in shuffle(allowedSlots):
    target = remaining / slotsLeft
    item   = generateItem({ floorD, slot, targetP: target })
    remaining -= P(item)
```

A goblin can fill 8–11 slots; per-slot targets stay sizeable.

### 4. The picker

[src/mechanics/power/item-gen.ts:78-260](../../src/mechanics/power/item-gen.ts):

For every (base × material × enhancement × enchantment) candidate,
weight is:

```ts
weight = spawnWeight(base)
       × spawnWeight(material)
       × spawnWeight(enchantment)
       × fit(targetP, P)
```

with a **symmetric Lorentzian** fit:

```ts
fit(target, P) = 1 / (1 + ((target - P) / scale)^2)
scale = max(1, |target| × softness)         softness = 0.20
```

Then a **weighted random** pick.

Floor gates inside the picker:

- `maxEnhancementForFloor(floorD) = clamp(ceil(floor/2), 1, 9)` — at
  floor 1 returns 1 (allows `+1`, blocks `+2`+).
- `range-gating.ts` filters by per-entry `minFloor/maxFloor` *if
  authored*. Most materials and enchantments don't author them.

### 5. Loot pipeline

[src/map/generation/population/default-loot.ts:80-150](../../src/map/generation/population/default-loot.ts):

```
lootBaseP = D(depth) × LOOT_FACTOR          LOOT_FACTOR = 0.85
targetP   = jitter(lootBaseP, rng)
generateItem({ floorD, targetP })           // same picker
```

So loot inherits the same shape as monster equipment.

---

## Root cause

The picker uses a **symmetric** preference for items whose P matches
the per-slot target. A wood dagger (P far below target) is *actively
de-weighted* the same way an artifact (P far above) would be. So
when the per-slot target lands somewhere near "Mithril Dagger +1 of
Perception"'s P, that item sits dead-center under the curve and wins
its share of rolls. Cheap-and-common floor-1 gear (wood, iron, no
enchant, no enhancement) loses on **fit**, not on rarity.

Three knobs compound:

1. **Symmetric fit** — biases against affordability.
2. **`D(1)` is full-player-sized** + `RACE_FRACTION = 0.5` → per-slot
   targets are big at floor 1.
3. **`spawnWeight` does not implement a strong rarity ladder** for
   materials/enchantments, so the picker's product still favours
   high-P items when their fit is good.

---

## Options (no per-content depth gates)

### A. Asymmetric fit (highest leverage)

Replace the symmetric Lorentzian with a one-sided curve:

```ts
fit(target, P) = P > target ? exp(-((P - target) / scale)^2)
                            : 1
```

(Or a milder asymmetric variant: full weight at P ≤ target with a
gentle bonus near target, hard exponential dropoff above.)

Result: anything **affordable** is acceptable; only items whose P
exceeds the budget are penalised. Combined with intrinsic
spawnWeights, the picker becomes "pick by rarity, capped by budget."

### B. Material / enchantment rarity ladder via `spawnWeight`

Make spawnWeight a steep rarity gradient — e.g. wood:100, iron:60,
steel:20, mithril:5, gold:2. Same for enchantments
(common:100, uncommon:30, rare:8). Even when a high-P pick is
affordable, low spawnWeight makes it a rare event.

This is "power-budget-pure": no depth gate, just a rarity dial that
already exists in the schema.

### C. Tighter softness

`DEFAULT_SOFTNESS: 0.20 → ~0.08`. Sharpens the fit so items more than
~16 % off-target get near-zero weight. On its own doesn't fix the
symmetric bias, but tightens the upper tail.

### D. Bias `RACE_FRACTION` higher

`0.5 → 0.85`. Most of `targetP` goes to race level; gear gets
crumbs. Side effect: low-growthP races still leak budget; high-growth
races spike to weird levels. **Not recommended on its own.**

### E. Per-race slot allow-lists

A goblin only equips MainHand (+ maybe Body). Counterproductive on
its own: the per-slot target gets *bigger* when slots count drops, so
that one slot picks even nicer gear. Useful only as flavour, not as a
fix.

### F. Hard floor on `equipBudget`

Below a depth-scaled threshold, monster spawns naked. Crude, but a
useful safety net.

---

## Recommended direction

**A + B (+ optionally C).**

- Rewrite `fit` as one-sided.
- Audit material and enchantment `spawnWeight` so rarity reflects
  intent (geometric ladder).
- Optionally tighten softness once A is in.

Why this combination:

- It keeps the power budget as the single source of truth.
- It pushes high-tier content out of low-budget pools *organically*
  — high-P combos sit in the asymmetric "above-budget" penalty zone
  at floor 1, and even at higher floors their low spawnWeight throttles
  frequency.
- It uses existing schema fields (`spawnWeight`) instead of inventing
  per-content `minFloor` annotations.

---

## Diagnostic step before the fix (ships first)

Before tuning the picker, surface **realized P** in the UI so we can
see actual numbers per item / per monster. Dev-only:

- `InspectPanel` (monster) — show `P_fighter` (race+level+gear) and
  `P_race` (race+level only).
- `ItemInspectPanel` — show `P_item`.
- `ItemTooltip` (hover on inventory / equipment slot) — show
  `P_item`.

Gated on `import.meta.env.DEV`. Computation already exists in
[src/mechanics/power/entity-p.ts](../../src/mechanics/power/entity-p.ts)
(`pFighterFromEntity`, `pEquippableFromEntity`).

---

## Subtasks

- [x] Write this research doc.
- [x] Wire `power` (dev-only) into `EntityStatus` and `ItemStatus`.
- [x] Wire `power` (dev-only) into `InventoryItemInfo`,
      `EquipmentSlotInfo`, and `HoveredItemData`.
- [x] Render `P` in `InspectPanel`, `ItemInspectPanel`, and
      `ItemTooltip`, gated on `import.meta.env.DEV`.
- [x] Add toggleable per-stat `P` breakdown in inspect panels and
      Character panel (separate `p-breakdown` module + UI).
- [ ] Play floor 1 and read the actual numbers.
- [ ] Decide A / A+B / A+B+C based on observed data.
- [ ] Implement chosen direction (separate plan / commit).

---

## Files of interest

- [src/mechanics/power/encounter-tuning.ts](../../src/mechanics/power/encounter-tuning.ts)
- [src/mechanics/power/difficulty.ts](../../src/mechanics/power/difficulty.ts)
- [src/mechanics/power/monster-level.ts](../../src/mechanics/power/monster-level.ts)
- [src/mechanics/power/equip-enemy.ts](../../src/mechanics/power/equip-enemy.ts)
- [src/mechanics/power/item-gen.ts](../../src/mechanics/power/item-gen.ts)
- [src/mechanics/power/p.ts](../../src/mechanics/power/p.ts)
- [src/mechanics/power/range-gating.ts](../../src/mechanics/power/range-gating.ts)
- [src/mechanics/power/entity-p.ts](../../src/mechanics/power/entity-p.ts)
- [src/map/generation/population/default-monsters.ts](../../src/map/generation/population/default-monsters.ts)
- [src/map/generation/population/spice-monsters.ts](../../src/map/generation/population/spice-monsters.ts)
- [src/map/generation/population/default-loot.ts](../../src/map/generation/population/default-loot.ts)
- [src/content/materials.ts](../../src/content/materials.ts)
- [src/content/enchantments.ts](../../src/content/enchantments.ts)
