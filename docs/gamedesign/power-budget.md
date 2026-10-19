# Power Budget & Difficulty Scaling

> **Status:** design proposal (2026-04-24). Formulas intentionally symbolic —
> concrete coefficients are tuning work and will live next to the
> implementation, not here.

This document specifies the overarching shape of five interlocked systems
from the Idea Box:

1. **Power budget** — a single scalar `P(x)` defined for any entity, item,
   enchantment, or hazard.
2. **Depth-based difficulty** — a scalar `D(floor)` that is itself a power
   value, i.e. the budget available to populate a floor.
3. **Smart item generation** — builds items so `P(item) ≈ target`.
4. **Difficulty-gated content** — every piece of authored content declares
   `[minD, maxD]` visibility range.
5. **Enemy equipment** — enemies have live inventories; generation adds gear
   until the enemy's total `P` reaches the target.

The systems share one unit (`P`). That is the load-bearing claim of the
design: if everything is measured on the same axis, loot rolls, spawn rolls,
trap placement, and balance debugging all reduce to the same arithmetic.

---

## 1. The power function `P`

`P` is a real number (usually positive — negatives are allowed for
cursed/penalty cases). Higher = stronger. It is **additive where
possible** and **derived from stats** rather than authored per-content.

### 1.1 Stat weights are the source of truth

Instead of authoring a `power` value on every base type, every material,
every race, etc., we author a single small table of **per-stat
weights**. `P` of any thing is then computed from that thing's stat
contributions.

```text
P_stats(stat_vector) = Σ stat_weight[s] · stat_vector[s]
```

The weight table is the only place power values are tuned. Adding a new
material that grants `+3 armor / -1 evasion` automatically gets a
correct `P` — no separate bookkeeping.

#### Initial Weight Policy

- All combat attributes (STR / DEX / CON / INT / WIL / AGI) share the
  **same** weight. Asymmetric weights would permanently privilege one
  build.
- PER and LCK are utility/meta and get their own (likely smaller)
  weights, tuned separately.
- Combat-derived stats (armor, evasion, accuracy, weapon damage,
  block, …) each get a weight, tuned via playtesting.
- `weight_weight = 0` for v1. Weight is already priced by the
  encumbrance/speed system in gameplay terms; double-pricing it via
  `P` would re-introduce the cross-axis interactions we're trying to
  avoid. The variable exists so we can revisit later.
- Linear weights only in v1. If a stat turns out to mis-price at
  extremes (classic case: AC soak with diminishing returns), we add
  a per-stat optional curve function then — cheap to layer on.

### 1.2 `powerModifier` — the escape hatch

Some properties don't reduce to stat arithmetic: silver's "+vs undead",
"rust-resistant", "flammable", a Flaming enchant's "+1d6 fire on hit",
Troll regen, "always crit when target weakened". These add an explicit
**`powerModifier: number`** that's summed alongside the stat-derived
total.

```text
P(thing) = P_stats(thing.stats) + thing.powerModifier
```

`powerModifier` defaults to `0`. It's used sparingly — if you find
yourself reaching for it on every entry, the stat-weight table is
under-specified and should grow a new stat instead.

### 1.3 Items

```text
P(item) = P_stats(item.stat_modifiers) + item.powerModifier
        + Σ P(enchant) for enchant in named_enchants
```

- `item.stat_modifiers` is the item's contribution to whoever wears it
  (`+damage`, `+armor`, `−evasion`, etc.). Base-type and material
  fold into this single vector at item-build time, so the legacy
  `P_baseType` / `P_material` split disappears.
- Enhancement (`+N`) is just a flat boost to the same stat vector
  (`+N` accuracy and/or damage, etc.), so it's already priced by
  `P_stats`. No separate `P_enhancement` formula needed.
- Current v1 enhancement effects are stat-specific: weapons add damage
  and accuracy, shields add block value, and armor only improves AC or
  EV when the final base-plus-material value for that stat is already
  positive.
- Random generation depth-caps enhancement levels with
  `ceil(floor / 2)` clamped to `1..9`, then still scores the selected
  `+N` through the exact stats it adds.
- Named enchantments (Flaming, Vampiric, Frost, Cursed) plug in with
  their own `P_stats + powerModifier`. Cursed/negative enchants have
  **negative** total `P`, which is how cursed-but-powerful items still
  fit a budget.

"Flaming Iron Long Sword +3" is the sum of: stat vector (Iron Long
Sword + +3 enhancement) plus the Flaming enchant's `P`.

### 1.4 Entities

```text
P(entity) = P_base(race, level)
          + P_attrs_delta(entity, race)
          + P_class(classId, level)
          + Σ P(item) for item in equipped
          + Σ P(ability) for ability in innate_abilities
```

- `P_base(race, level)` prices the *racial identity* at that level: the
  HP/MP pool, regen rates, baseline attributes, and any innate
  passives. It uses `P_stats` over a derived race stat vector
  (HP, MP, regen, racial baseline attributes, …) plus a `powerModifier`
  for traits that resist quantification.
- `P_attrs_delta(entity, race) = P_stats(entity.attrs − race.baseline_attrs)`.
  Subtracting the race baseline avoids double-counting: a Goblin's
  baseline 8 STR / 12 DEX is already inside `P_base(goblin)`. Only
  attribute *deviations from racial baseline* are charged here.
  A "default" goblin has `P_attrs_delta = 0`; a min-maxed goblin
  pays for its extra points.
- Equipment, abilities, class — same unit, plug in directly.

This formulation guarantees **player–enemy symmetry**: a `P=200` mage
and a `P=200` fighter are interchangeable from the spawner's POV,
which the encounter-shape cap (§5.2) relies on.

### 1.5 Abilities, spells, enchantments, traps

Each declares its own `stats` (where applicable) and a `powerModifier`.
Triggered effects, persistent buffs, and innate passives all use the
same shape — there's no special "abilities table".

For traps specifically, the floor-budget summation weights them by a
small `trap_weight < 1` factor (traps are one-shots, not persistent
threats — see §3.2).

### 1.6 Why additive?

Idea Box explicitly flags "prefer additive bonuses over multiplicative"
for the race+class system. We extend that principle to `P` itself.
Multiplicative stacking is the single fastest way to make a budget
system produce 1-shot monsters, so we ban it at the formula level.
Stat-derived `P` makes this constraint trivial to enforce: weighted
sums are additive by construction.

---

## 2. Depth → difficulty

### 2.1 Difficulty is a budget

`D(floor)` is not an enum tier; it is a `P` value. "A floor of difficulty
D" means "the generator is allowed to spend approximately D power on
contents."

```text
D(floor) = D_0 + growth(floor)
```

`growth` is designer-tunable but should be **roughly linear with small
super-linear bend**, not exponential. Exponential depth curves force
exponential power curves on items, which blows up the balance space.

Floors also carry an optional **theme** (Crypt, Goblin Warren, …) which
is orthogonal to `D` and only filters the content pool (see §3.1).

### 2.1.1 Calibrating `D_0` from character creation

`D_0` is **not** a designer-magic-number. It's derived:

```text
D_0 = α · P(starting_player)
```

where `P(starting_player)` is the power of a freshly-created level-1
character. Since balance policy says all playable race+class combos
must be approximately equipower at level 1, we can compute `P` for
*every* starting combination and use the average (or min, for a more
generous floor 1) as the calibration anchor. `α` is a small constant
(e.g. 0.8–1.2) that decides whether floor 1 is slightly easier or
slightly harder than the player.

This has three nice consequences:

1. **No magic numbers at the floor's origin.** Floor 1 is anchored to
   the same `P` axis as everything else.
2. **Character creation balance is auto-checkable.** If `P` varies
   widely across starting race+class combos, that's a starting-balance
   bug surfaced as data, not playtester complaints.
3. **`D_0` updates automatically** when content (new race, new
   starting class, attribute weight retuning) shifts the player power
   baseline. No second round of manual calibration.

### 2.2 Per-floor content budget split

A floor's `D` is divided into sub-budgets:

| Sub-budget       | Share (initial) | Notes                                   |
|------------------|-----------------|-----------------------------------------|
| Enemy budget     | ~70 %           | Spent spawning and equipping enemies.   |
| Loot budget      | ~20 %           | Items in chests, floor drops, shops.    |
| Hazard budget    | ~10 %           | Traps, environmental effects.           |

Shares are per-floor parameters and can be overridden by theme
(a Trap Gauntlet room spends 60 % on hazards).

Equipment on enemies is charged to the **enemy budget**, not the loot
budget — otherwise kill-the-orc-for-his-armor double-counts.

### 2.3 Jitter

Each floor rolls `D' = D(floor) * (1 + jitter)` with small bounded
jitter (±10 %). This prevents every floor-5 from feeling identical and
lets occasional spike floors happen naturally.

---

## 3. Content gating: `[minD, maxD]`

### 3.1 The declaration

Every piece of authored content (race, class, base type, material,
enchantment, trap, unique item, unique enemy) declares:

```ts
{
  minD: number,    // below this difficulty, never appears
  maxD: number,    // above this difficulty, never appears
  weight: number,  // relative pick weight when in range
  themes?: string[], // optional theme filter
}
```

- `minD` is the **floor gate** — content under-powered for the floor is
  excluded. No fire traps on floor 1; no goblins on floor 100.
- `maxD` is the **ceiling gate** — lets designers retire content. Wooden
  clubs disappear by mid-game even if a goblin happens to show up.

### 3.2 The goblin-on-floor-100 question

This is the central design question, and the answer is:

> **Monsters gate on their total `P` after equipment, not on their naked
> race+class `P`.**

The `minD/maxD` on a monster *template* describes the band where the
template itself is thematically appropriate. Goblins set `maxD` so they
time out of the pool around mid-game — not because a fully-geared Goblin
Warlord *couldn't* hit a floor-100 power target numerically, but because
seeing goblins on floor 100 is bad gameplay texture. The budget is in
service of flavor, not the other way around.

So in practice:

- **Floor 1:** naked goblins, maybe a rusty dagger. Pool filtered to
  low-`minD` content.
- **Floor 10:** equipped goblins, orcs, maybe a small dragon. Goblins
  still in pool.
- **Floor 100:** dragons, liches, demons. Goblins *gone* — their
  `maxD` expired floors ago. Not because they couldn't be power-boosted
  there, but because "uber-gobbo spam" is not the fantasy we want.

We keep a **"reappearance" escape hatch** for special cases: a single
goblin template flagged `neverExpires: true` can still show up as e.g.
the minion of a necromancer on floor 100. This is authored, not
procedural.

### 3.3 Why ranges, not tiers

Tiers (`common / uncommon / rare / legendary`) collapse a continuous
space into 4 buckets and then force designers to re-tier everything
when they add floor 15. Ranges scale indefinitely and make the rarity
curve an emergent consequence of range widths.

---

## 4. Generation algorithms

### 4.1 Enemy spawn — the selection problem

Goal: pick a multiset of monsters whose sum of `P` ≈ enemy budget,
drawn from the pool of templates in range for this floor.

This is bin-packing. An exact solver is overkill; we use a greedy
budgeted sampler:

```text
pool = templates where minD ≤ D(floor) ≤ maxD
       and theme matches (if floor has theme)
remaining = enemy_budget
while remaining > min_affordable(pool):
    # weight each template by its declared weight AND by how well it
    # fits the remaining budget (templates that would overshoot are
    # down-weighted, not excluded)
    template = weighted_pick(pool, fit_fn(remaining))
    enemy = instantiate(template)
    equip_enemy(enemy, per_enemy_budget(template, remaining))
    remaining -= P(enemy)
```

Key properties:

- Equipment is allocated **per-enemy** from a slice of remaining budget.
  A floor-10 goblin gets a small equipment slice; a floor-10 orc gets a
  bigger one. The split is roughly proportional to the template's base
  `P`, so stronger enemies also get better gear, preventing a dungeon
  full of naked orcs and one over-equipped goblin.
- The loop can **undershoot** by design. "≈ budget" is not "≤ budget"
  — we accept ±15 % overshoot to avoid degenerate cases where the
  leftover budget can only buy a second rat.
- Elite/boss floors simply raise `D` and optionally bias pick weight
  toward fewer-bigger (pick the highest-`P` templates that fit first).

### 4.2 Enemy equipment

Given an enemy's equipment budget `E`, we fill slots until spent:

```text
remaining = E
slots = allowed_slots(enemy.race, enemy.class)
shuffle(slots)
for slot in slots:
    target = remaining / slots_left
    item = generate_item(slot, target, depth_range)
    equip(enemy, item)
    remaining -= P(item)
```

`generate_item` is the same routine used for floor loot (§4.3), called
with a target power. All equipped gear drops on death — this is the
"Enemy equipment system" from the Idea Box, and it cleanly unifies
enemy generation and loot distribution.

Traditional loot tables still exist for chests, quest rewards, shops,
and boss guaranteed drops — they're charged to the loot budget, not the
enemy budget.

### 4.3 Smart item generation

Given `(slot_or_category, target_power, floor)`:

```text
1. Pick a base type from the range-filtered pool, weighted by fit to target.
2. Pick a compatible material from the range-filtered pool.
3. Let slack = target - (P_baseType + P_material).
4. Spend slack on enhancement and/or named enchantments:
     - Sometimes "weak base + strong enchants" (slack goes to enchant pool).
     - Sometimes "strong base + no enchants" (pick a higher base type,
       leave slack small).
     - Cursed variants: spend MORE than slack on positive axes, then
       add a negative-power curse to rebalance. Net P matches target,
       but the item is spiky.
5. If slack is still positive after caps, increase +N.
6. If all caps hit and we overshot, pick a downstream item instead.
```

This is what turns "budget = 150" into the full 4-axis `{Flaming} Iron
Long Sword +2`. The cursed/unique/legendary branches are special-cased
extensions of the same routine.

### 4.4 Unique/legendary items and enemies

Uniques bypass procedural material × base-type composition but **still
declare a `P` and a `[minD, maxD]`** so the scheduler can include them.
A unique has a very low `weight` (so it's rare) and is removed from the
pool once placed in a run (so the same Moonblade doesn't appear twice).

---

## 5. Resolved policy & deferred questions

### 5.1 Resolved

- **Attribute weights.** Combat attributes (STR/DEX/CON/INT/WIL/AGI)
  share the same `P` weight. PER and LCK are utility/meta and get
  their own (likely smaller) weights. See §1.1.
- **Player scaling is fixed, not adaptive.** `D(floor)` is a function
  of depth and nothing else. The game does **not** scale to the
  player. An OP player earns an easier run; that's balance work for
  designers, not engine work.
- **Budget granularity: per-floor for now.** Per-room may come later
  as a refinement; for v1 the whole floor shares one budget split
  into enemy/loot/hazard slices.

### 5.2 Encounter-shape constraint (important)

Raw budget equality hides a design trap: one enemy of `P=1000` and
ten enemies of `P=100` both satisfy "enemy budget ≤ 1000", but the
first is an instant-death wall for a `P=100` player while the second
is balanced.

The spawner therefore constrains **per-entity power relative to the
floor's expected player power band**, independently of the total
budget:

```text
P_entity_max = k_hard * P_player_band(floor)
```

where `P_player_band(floor)` is the designer's assumed player power
at that depth (a static curve, NOT sampled from the live player per
§5.1) and `k_hard` is a small multiplier (e.g. 1.5–2.5) capping how
much stronger a single enemy may be than the expected player. A
floor may spend 1000 power on ten `P=100` goblins but **may not**
spend it on one `P=1000` demigod. Bosses/elites are the escape
hatch — they carry a flag that raises their personal cap.

This is the single most important addition the power system gets
from "total budget" alone.

### 5.3 Deferred

- **Negative-power floor** on cursed items (can `P` go negative
  overall, or only on the enchant axis?). Not urgent; decide when
  implementing cursed items.
- **Encounter locality vs budget globality.** The budget prices a
  floor as one number, but combat is local: spreading a `D=30`
  floor across three scattered `P=10` enemies produces three
  trivial 1v1 fights, not one `D=30` challenge. §5.2 makes this
  worse (cap prevents "all budget on one enemy"). The design
  philosophy should shift from per-floor to per-encounter budgets,
  where an encounter is any coherent combat context (pack, single,
  enemy + hazard, choke-point ambush). Full problem statement,
  candidate solutions (encounter-first generation, per-room
  pinning, AI alerting, patrol + set-piece split, higher α,
  deliberate difficulty variance), and recommended direction in
  [research/encounter-locality.md](research/encounter-locality.md).
  **Not blocking v1** — the per-floor bin-packer still ships; this
  guides step 6 tuning and the post-v1 follow-ups (group spawning,
  AI alerting, dungeon gen v2).

### 5.4 Group spawning — sibling system, not inside this doc

Instead of every enemy being rolled independently, authors can define
**group templates**: "pack of wolves", "goblin raid", "wolf pack with
alpha". A group template specifies:

- a roster (fixed species or choose-from-pool),
- relative level/power ratios between members (the alpha is +2 levels
  or another race, followers are base),
- optional group-level discount (a coordinated pack is slightly
  cheaper than the sum of its members to reflect positioning AI).

The spawner then picks either individual templates or group templates
from the same pool, charged to the same enemy budget. Group templates
also carry `minD/maxD` range and weight.

This is a proper follow-up feature, not part of the initial build.
Tracking it here so it isn't lost; when scheduled it gets its own
design doc under `docs/gamedesign/`.

---

## 6. Proposed build order

Implementation-wise, these systems stack. Suggested order (not in this
doc's scope to detail — plan files will cover it):

1. **Stat-weight scaffolding** — author the per-stat weight table and
   `powerModifier` fields on the relevant data shapes. Implement pure
   `P_stats()`, `P(item)`, `P(entity)` functions with unit tests. No
   gameplay behavior change yet.
2. **Calibration & dev overlay** — compute `P(starting_player)` for
   every playable race+class combo, expose `P(player)`, `P(floor
   contents)`, and `D(floor)` in a dev overlay. This is the "are
   classes equipower at level 1?" diagnostic. `D_0` is set from this
   data, not by hand.
3. **Range gating** — add `minD/maxD/weight` (+ optional `themes`) to
   content, filter the existing spawn tables through it. Existing
   values calibrated so visible behavior is ~unchanged.
4. **Smart item generation** — switch loot rolls to budget-driven via
   the §4.3 algorithm.
5. **Enemy equipment + budget-driven spawns** — switch enemy spawning
   to the §4.1 bin-packer with the §5.2 per-entity cap, add the §4.2
   equipment loop, drop-on-death. This is the visible
   gameplay-changing step.
6. **Tuning pass** — playtesting, adjusting stat weights and
   `powerModifier`s. This is the "lots of trial and error" phase you
   mentioned.

Group spawning (§5.4) is a follow-up after step 6.

---

## 7. Dev overlay

The `b` key toggles the floating `power-budget` panel in DEV builds only; it is tree-shaken from production through `import.meta.env.DEV`. It is closed by default. Open it during playtesting to spot mispriced content and starting-balance drift. It shows:

- **Calibration:** `D₀` and the min, mean and max `P` over every playable race and class combination; a spread above 20 % is highlighted.
- **Floor:** `D(floor)` and `P(player)`.
- **Realized:** the summed `P` and count of the enemies and loot actually on the floor, against the budget (a large `Δ` means mispriced content).

The computation is in `src/mechanics/power/entity-p.ts`; the per-turn snapshot is built in `src/ui/ui-sync-listener.ts`.
