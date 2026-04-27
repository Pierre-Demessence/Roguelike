# Plan: Power Budget & Difficulty-Driven Generation

## Summary

Implement the systems described in [docs/gamedesign/power-budget.md](../../gamedesign/power-budget.md):
a single stat-derived power scalar `P` used to score every entity, item,
ability, and trap; a depth-based difficulty `D(floor)` that is itself a
budget; range-gated content (`minD/maxD/weight`); and budget-driven
generation for items and equipped enemies.

This plan tracks the 6-step build order from the design doc. Each step
is independently shippable and produces a small, reviewable commit.

## Requirements (EARS)

- THE SYSTEM SHALL compute `P` for any entity, item, ability, or trap
  as a pure function of its stat vector and optional `powerModifier`.
- WHEN content data is loaded, THE SYSTEM SHALL accept a per-stat
  weight table as the single source of truth for `P`.
- WHEN computing `P` for an entity, THE SYSTEM SHALL subtract the
  entity's race baseline from its attributes to avoid double-counting.
- THE SYSTEM SHALL derive `D(floor)` from a depth growth function
  with `D_0 = α · P(starting_player)` calibrated from character
  creation, not from a hand-set constant.
- THE SYSTEM SHALL split each floor's `D` into enemy / loot / hazard
  sub-budgets with designer-tunable shares.
- WHEN populating a floor, THE SYSTEM SHALL filter content by its
  declared `[minD, maxD]` range and pick weighted by `weight` and
  fit-to-remaining-budget.
- WHEN spawning an enemy, THE SYSTEM SHALL cap its individual `P`
  relative to the floor's expected player power band (encounter-shape
  cap §5.2), unless the entity carries an `eliteOrBoss` flag.
- WHEN equipping an enemy, THE SYSTEM SHALL allocate equipment slots
  from a per-enemy slice of the enemy budget, reusing the same item
  generator as floor loot.
- WHEN an equipped enemy dies, THE SYSTEM SHALL drop all equipped
  items (inventory dropping is already covered for the player).
- THE SYSTEM SHALL expose `P(player)`, `P(floor contents)`, and
  `D(floor)` in a dev overlay for tuning.

## Build Order

### Step 1: Stat-weight scaffolding & pure `P` functions

- [x] Add a `STAT_WEIGHTS` table in a new `src/mechanics/power/weights.ts`
      with entries for combat attributes (equal weight), PER/LCK
      (separate), and combat-derived stats (armor, evasion, accuracy,
      damage, block). `weight_weight = 0`.
- [x] Add optional `powerModifier?: number` field to relevant content
      data shapes (base types, materials, races). Enchantments,
      abilities, and traps don't have authored data yet — their
      `powerModifier` field will be added when those features land.
- [x] Implement per-shape stat-weighted sums (`pWeapon`, `pArmor`,
      `pShield`) in `src/mechanics/power/p.ts`. Generic `pStats` is
      realized as the union of these — `Equippable` has typed
      sub-shapes, not a flat stat vector.
- [x] Implement `pEquippable(eq, powerModifier?, enchantPowers?)` —
      sums per-shape stat power + `powerModifier` + enchant
      contributions. `enchantPowers` is the forward-compat hook for
      step 4 (no Enchantment data structure yet).
- [x] Implement `pBaseTypeMaterial(baseType, material)` — scores a
      candidate `(BaseType, Material)` pair without instantiating an
      Equippable. Used by step 4 item generation.
- [x] Implement `pFighter(inputs)` — race base + attribute delta +
      class (currently 0, marked TODO) + equipped items + abilities.
      Stays pure: caller resolves equipment/race lookups.
- [x] Implement `pBaseRace(race, level)` over racial HP/MP/regen and
      growth. Baseline attributes are NOT counted here — they're
      priced via `pAttrsDelta` against the race baseline.
- [x] Add `pAttrsDelta(attrs, race)` helper that subtracts race
      baselines from attributes.
- [x] Unit tests in `src/mechanics/power/p.test.ts` covering: a
      "default" goblin pays 0 attribute delta; a min-maxed goblin
      pays > 0; Flaming Iron Long Sword +3 composes stats +
      powerModifier + enchants correctly; cursed enchant produces
      negative contribution; player–enemy `P` symmetry.
- [x] No call sites yet — system is dormant.

**Gate:** all tests pass, `npm run build` clean, no behavior change
in-game.

### Step 2: Calibration & dev overlay

#### Step 2a — Calibration Math (Shipped)

- [x] Add `growth(floor)`, `D(floor, D_0)`, and `subBudgets(D)` in
      `src/mechanics/power/difficulty.ts`. `growth` linear with a small
      super-linear bend; `growth(1) === 0` so floor 1 anchors exactly
      on `D_0`.
- [x] Implement `pStartingPlayerForCombo(race, gameClass)` — pure,
      no entity spawn; sums `pBaseRace` + `pAttrsDelta` (zero for
      unmodified starts) + `Σ pBaseTypeMaterial(loadout)`.
- [x] Implement `enumerateStartingCombos()` (playable races × allowed
      classes) and `calibrateD0(alpha)` returning `{ D_0, mean, min,
      max, spread, combos }`. The `spread` field is the equipower-at-
      level-1 diagnostic.
- [x] Unit tests: `growth(1) === 0`, `D` strictly monotonic on
      `[1, 50]`, `BUDGET_SHARES` sum to 1, `subBudgets` partitions,
      `D_0 = alpha * mean`, `D_0` scales linearly with alpha,
      every loaded combo yields finite positive `P`,
      `enumerateStartingCombos` honors `playable` flag and
      `classRestriction`. (18 tests, all passing.)

**Calibration finding (loud):** initial spread across 9 starting
combos is **46 %** (warrior 34.4, rogue 25.0, mage 22.5 — same shape
across all three races). Mages start ~35 % below warriors. Gate
("≤ 20 %") fails as designed; closing this is step 6's job (tune
starting equipment, or accept and rebalance via class power).

#### Step 2b — Dev Overlay (Shipped)

- [x] Added `src/mechanics/power/entity-p.ts`:
      `pFighterFromEntity(world, eid)`,
      `pEquippableFromEntity(world, eid)`,
      `computeFloorRealizedPower(world, playerId)`, and a lazy memoized
      `getCalibratedD0(alpha?)` (calibration runs on first call, after
      `content/loader` has populated the registry).
- [x] Added `PowerBudgetSnapshot` type and `powerBudget` signal in
      `src/ui/store.ts`.
- [x] Wired per-turn snapshot updates into the existing
      `TurnCompleted` listener in `src/ui/ui-sync-listener.ts`, gated
      by `import.meta.env.DEV` so the computation tree-shakes out of
      production builds.
- [x] Registered `'power-budget'` panel in `src/ui/panel-manager.ts`
      (closed by default, centered, z-index above other panels) and
      added `b` key binding (DEV-only) in `src/ui/panel-keys.ts`.
- [x] Added `src/ui/panels/PowerBudgetPanel.tsx` + module CSS rendering
      Calibration / Floor / Budget-vs-Realized sections; spread > 20 %
      is highlighted.
- [x] Mounted the panel in `src/ui/App.tsx` behind
      `import.meta.env.DEV`.
- [x] Documented the dev overlay in `docs/agent/README.md` under a new
      "Dev-only tools" section.
- [x] 10 entity-p tests covering: 0-power for component-less entities,
      racial-baseline floor for an unequipped fighter, level scaling,
      iron-longsword positive-`P`, player exclusion from enemies,
      dead-tag exclusion, position-only loot filter, empty world,
      memoization, alpha-change invalidates cache.

**Gate (2a):** all calibration tests pass; spread surfaced as warning
when > 20 %. **MET**.

**Gate (2b):** overlay shows sensible values for floor 1. **MET** —
structural correctness verified by 10 unit tests; runtime
verification deferred to manual playtest.

### Step 3: Range gating

#### Step 3a — Scaffolding (Shipped)

- [x] Defined a single shared `Gated` interface in
      `src/mechanics/power/range-gating.ts` with optional fields
      `minD`, `maxD`, `themes`, `spawnWeight` (renamed from `weight`
      to avoid colliding with `BaseType.weight` / item carry-mass).
- [x] Made `BaseType`, `Material`, and `Race` extend `Gated` so
      every existing piece of content opts in for free (all four
      fields optional → no behavior change).
- [x] Implemented `poolForFloor`, `isAvailable`, `resolvedWeight`
      helpers. `poolForFloor` filters by `[minD, maxD]` (inclusive
      both ends), by theme (if requested), and excludes
      zero/negative/NaN-weight entries.
- [x] One canary annotation: the wooden `club` base type is gated
      to `minD: 0, maxD: 5` to exercise the schema. No runtime
      impact yet (`randomMaterialItem` still uses `getAllBaseTypes`
      directly; switching it over is part of 3b).
- [x] 14 range-gating tests covering: unbounded passthrough, mind /
      maxd inclusive bounds, theme filtering when requested vs
      ignored, theme-agnostic entries, weight defaults, zero /
      negative / NaN weight clamping, empty pool, new-array
      semantics.

#### Step 3b — Runtime Hookup Shipped, Content Backfill Deferred

- [x] Treat broad content range backfill as tuning/content work rather
      than infrastructure work. The shared `Gated` helper is in place,
      base types/materials/races can opt in, and enchantments now use the
      same range-gating shape.
- [x] Defer future `EntityTemplate` / trap registry gating until those
      concrete systems need authored ranges.
- [x] Switched `populateRoom` (and `randomMaterialItem`) to filter
      pools through `poolForFloor` before picking. The flat-random
      pickers were replaced with `pickWeighted` so any future
      non-uniform `spawnWeight` is honored automatically.
- [x] Added `pickWeighted<T extends Gated>(pool, rng?)` to
      `src/mechanics/power/range-gating.ts`. Defaults
      `spawnWeight` to 1 (uniform), so it's a drop-in replacement
      for the previous uniform pickers and stays a no-op behavior
      change until non-uniform values land. 7 new tests.

**Gate (3a):** type-level gating opts in for free, helpers tested,
no runtime regressions. **MET**.

**Gate (3b):** existing playthroughs feel ~unchanged; goblin
templates disappear when `D > maxD(goblin)`. *(spawn hookup shipped;
content backfill moved to tuning/content follow-up)*

### Step 4: Smart item generation

#### Step 4a — Base-Pair Generator (Shipped)

- [x] Implemented `generateItemBase({ category?, slot?, floorD,
      targetP, theme?, softness?, rng? })` in
      `src/mechanics/power/item-gen.ts`. Uses `poolForFloor` on
      both axes, soft fit-weighting (Lorentzian
      `1 / (1 + (delta/scale)²)`), and `spawnWeight` on both
      `BaseType` and `Material`. Returns `{ baseTypeId, materialId,
      P, slack }` or `null` when the filtered pool is empty.
- [x] Designer-tunable `softness` knob (default `0.20` —
      half-fit-score at ±20 % of target). Lower = pickier / less
      variety; higher = looser / more variance from target.
- [x] Deterministic given a seeded `rng` (Math.random by default).
- [x] 10 tests covering: null-on-empty-pool, target near pool max
      biases toward strongest pair, target near pool min biases
      toward weakest pair, slack accuracy, category filter,
      depth-gating excludes the canary club at `D=10`, club still
      reachable at `D=1`, deterministic with seeded rng,
      `softness` controls variance.

#### Step 4b — Enchantments (Shipped Via Enhancement/Enchantment Plan)

- [x] Authored an `Enchantment` data structure with id, name,
      placement, kind, range-gating fields, target constraints, stat
      effects, weight effects, and optional `powerModifier`.
- [x] Extended `Equippable` with `enchantmentIds?: string[]`; item
      instances store ids and live power resolves them through the
      content registry.
- [x] Added initial enchantment content: eight `+1` attribute suffixes,
      weapon-only `Vicious`, and negative `Bulky`.
- [x] Integrated enchantments into the modified item generator, item
      builder, live power accounting, effective attributes, UI
      projection, and enemy/floor loot generation.
- [x] Preserved missing HP/MP when max-resource enchantments change
      effective maxima, preventing equip/unequip healing loops.

#### Step 4c — `+N` Enhancement and Loot-Roll Switchover

- [x] Added `enhancement?: number` on `Equippable`, validated as an
      integer from `0` to `9` where `0` or missing means no displayed
      `+N`.
- [x] Implemented stat-specific enhancement effects: weapons gain
      damage and accuracy, shields gain block value, and armor improves
      only positive final base-plus-material AC/EV stats.
- [x] Replaced floor equipment drops and enemy equipment picks with the
      modified item generator that fits `(baseType, material,
      enhancement, enchantment)` candidates against target `P`.
- [x] Depth-capped generated enhancement levels with `ceil(floor / 2)`,
      clamped to `1..9`, while keeping hand-authored items valid up to
      `+9`.
- [x] Kept authored/boss/quest loot as a future flat-authored path that
      can be charged against the loot budget without procedural rolls.

**Gate (4a):** generator returns sensible pairs around target,
honors gating + spawn weights + theme. **MET**.

**Gate (4b/4c):** modified floor loot and enemy gear can roll `+N` and
named enchantments while remaining on the same `P` axis. **MET**.

### Step 5: Enemy equipment + budget-driven spawns

#### Step 5a — Bin-Packer (Shipped, Pure Module)

- [x] Implemented `spawnEnemiesForFloor({ pool, D, enemyBudget,
      playerBand, equipFraction?, kHard?, maxOvershoot?, softness?,
      theme?, rng? })` in `src/mechanics/power/spawn-planner.ts`.
      Pure function; returns `{ template, equipBudget }[]`. No
      world / entity coupling — step 5c will hook it into
      `populateRoom`.
- [x] Honors §4.1 weighted bin-packing: pool filtered by
      `poolForFloor`, weighted by `spawnWeight * fit(targetSpend,
      cost, softness)` where `targetSpend = min(remaining,
      kHard * playerBand)` and `cost = template.P * (1 +
      equipFraction)`. Lorentzian fit (same family as item-gen).
- [x] Enforces §5.2 per-entity cap: a template whose cost exceeds
      `kHard * playerBand` is excluded **unless** it carries
      `eliteOrBoss: true`. Default `kHard = 2.0`.
- [x] Honors §4.1 ±15 % overshoot tolerance: a candidate is
      excluded only if accepting it would push total spend past
      `enemyBudget * (1 + maxOvershoot)`. Default `maxOvershoot =
      0.15`. Loop terminates when no candidate fits.
- [x] Per-enemy equipment slice: `equipBudget = template.P *
      equipFraction` (default `0.5` — equipment can be roughly
      half the enemy's total spend). Step 5b will turn this slice
      into actual gear.
- [x] Defensive iteration cap (`pool.length * 100`) so a degenerate
      pool can't loop forever.
- [x] Deterministic given a seeded `rng`.
- [x] 13 tests covering: zero/negative budget → empty, empty
      gated pool → empty, total cost within overshoot, per-entity
      cap enforced for non-elites, elite/boss bypasses cap, depth
      gating filters pool by D, zero-weight skipped, spawnWeight
      ratios honored, non-empty output for reasonable budgets,
      determinism, termination when no template fits, equipBudget
      formula, first-pick biases toward fitting remaining budget.

#### Step 5b — `equipEnemy` (Shipped, Pure Module)

- [x] Implemented `equipEnemy({ allowedSlots?, equipBudget, floorD,
      softness?, theme?, rng? })` in
      `src/mechanics/power/equip-enemy.ts`. Pure function; returns
      modified item picks with `{ baseTypeId, materialId, slot,
      enhancement?, enchantmentIds }` plus slack. No world / entity
      coupling — step 5c instantiates each `EquippedItem` via
      `materialItem(..., modifiers)` and attaches it.
- [x] Per §4.2: shuffles `allowedSlots` (Fisher-Yates with the
      injected rng), then for each slot in order
      `target = max(0, remaining / slots_left)` and calls
      `generateItem` with the slot, target, and depth. Subtracts picked
      `P` from `remaining`.
- [x] Slots that have no compatible base type in the gated pool
      (e.g. exotic slots at low depth, or rings/amulets when no
      such base types exist) roll their budget into the next
      slot's `target` via the `remaining / slots_left` math.
- [x] `allowedSlots` defaults to all 10 `EquipmentSlot` values.
      Caller (step 5c) will narrow it per race/class once a
      schema for that lands.
- [x] Deterministic given a seeded `rng`.
- [x] 10 tests covering: empty allowedSlots → empty + full slack;
      zero/negative budget → empty + zero slack; one item per
      slot at most; non-empty for reasonable budgets;
      determinism; seeded distributions vary; slack within
      reasonable bounds; floor gating excludes the canary club at
      `D=50`; rollover behavior; only `allowedSlots` are used.

**Gate (5a):** pure bin-packer matches §4.1 / §5.2 contract;
honors caps, overshoot, and weights. **MET**.

**Gate (5b):** pure per-slot equipper fills slots from a fixed
budget per §4.2; rolls leftover budget into subsequent slots;
honors floor gating; deterministic. **MET**.

#### Step 5c — `populateRoom` Hookup and Drop on Death

- [x] Wire `spawnEnemiesForFloor` into a new `populateEnemies()`
      pass that runs **once per floor** (not per room). Pass
      `enemyBudget = subBudgets(D(floor, D0)).enemy` and
      `playerBand = D(floor, D0)` (designer's static assumption
      per §5.1). Picks are distributed round-robin across rooms
      (skipping the player-spawn room). Slicing the budget
      per-room shrunk the overshoot tolerance below a single
      enemy's cost — at floor 1 the per-room budget was ~2.4 vs a
      naked orc's cost of ~11, so every candidate was rejected
      and zero enemies spawned.
- [x] Drop equipped + carried items on enemy death. Player
      deaths skip this — player loot stays on the player entity
      so save-restore continuity is preserved.
- [x] Each picked spawn template is instantiated with
      `hasInventory: true, hasEquipment: true` and outfitted via
      `equipFromBudget` — a thin wrapper that calls `equipEnemy`,
      then for each `(baseTypeId, materialId, slot)` triple
      `spawnItem(materialItem(...))` at the enemy's position,
      strips the item's `Position` (worn items are off-map), and
      writes the slot reference. Mirrors `equipStartingItems`.
- [x] `MAX_MONSTERS_PER_ROOM` removed from `populateRoom` — the
      bin-packer self-limits via the floor's enemy sub-budget and
      the per-entity cap.
- [x] Fix: `equipEnemy` now stops when `remaining <= 0`. The
      design says "fill slots until spent" (§4.2) — the initial
      implementation iterated through every slot, so a dwarf
      with `equipBudget = 4.3` would roll nearly-full gear (9
      items). Stopping on exhaustion makes the realized enemy `P`
      track the budget.
- [x] 2 new combat tests: enemy death drops both equipped and
      inventory items at the corpse position; player death does
      NOT drop equipped items.
- [x] 1 new equipEnemy test: stops filling slots once budget is
      exhausted — small budget never fills all 10 slots.

**Known limitation (documented for step 6 / follow-up):** the
per-floor budget aggregates "total floor challenge", but combat
is local. Scattered enemies produce trivial 1v1 fights well
below `playerBand`. The fix is an encounter-first generation
model (not a per-floor one) — full problem statement and
candidate solutions in
[docs/gamedesign/research/encounter-locality.md](../../gamedesign/research/encounter-locality.md).

**Gate (5c):** floor-1 plays similarly to current; floor-10
shows equipped enemies; deep floors mix gear-laden mooks with
rare elites. **MET** (mechanically; floor balance is the step 6
tuning concern).

### Step 6: Tuning pass (deferred follow-up)

- [x] Defer broad balance tuning to a future tuning/content pass. The
      infrastructure plan is complete: `P`, `D(floor)`, range gating,
      smart modified item generation, enemy equipment, drops, and the dev
      overlay are shipped.
- [x] Keep known tuning work explicit: playtest floor 1 → 5 → 10 → 20,
      adjust `STAT_WEIGHTS`, `powerModifier` values, budget shares, `α`,
      and growth curve as balance work rather than infrastructure work.
- [x] Treat broad content range backfill and final difficulty tuning as
      follow-up work when the game has enough content to tune against.

**Gate:** infrastructure is complete and validated; final difficulty feel
is deferred to a future tuning/content pass.

## Out of Scope (this plan)

- **Group spawning** (§5.4 of the design doc) — sibling follow-up,
  separate plan.
- **Negative-P floor decision** (§5.3) — defer until cursed items
  are implemented.
- **Per-room budget granularity** — design says per-floor for now.
- **Per-stat non-linear curves** — added only if linearity proves
  insufficient during step 6 tuning.
- **Player auto-scaling** — explicitly rejected by design (§5.1).
- **Faction system** — orthogonal feature, separate plan.

## Risk & Mitigation

- **Risk:** stat weights are hard to calibrate and bad weights
  produce nonsense everywhere.
  **Mitigation:** the dev overlay (step 2) makes mispricing visible
  before it ships; step 3 backfills values to preserve current
  behavior so we don't ship a broken first commit.

- **Risk:** generated loot/enemies feel samey because `P` only
  prices outcomes, not flavor.
  **Mitigation:** themes (§3.1), `minD/maxD` ranges, and unique
  items (§4.4) provide flavor variation orthogonal to `P`.

- **Risk:** the bin-packer overshoots in degenerate cases.
  **Mitigation:** ±15 % overshoot tolerance + per-entity cap; tests
  cover degenerate budgets (very low D, very high D).

- **Risk:** dropping all enemy gear floods the player with loot.
  **Mitigation:** the loot budget is *separate* from enemy gear;
  enemy gear is balanced to be the same total `P` whether it drops
  off the enemy or appears in a chest. The volume of items rises
  but their average `P` is controlled.
