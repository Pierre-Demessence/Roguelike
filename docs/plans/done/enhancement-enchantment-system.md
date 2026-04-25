# Plan: Enhancement and Enchantment System

## Summary

Implement the system described in
[docs/gamedesign/enhancement-enchantment-system.md](../../gamedesign/enhancement-enchantment-system.md):
numeric `+N` item enhancements, named enchantments, initial attribute
suffixes, a weapon-only `Vicious` enchantment, a negative `Bulky`
enchantment, and power-budget-aware item generation.

This plan continues the deferred Step 4b and Step 4c work from
[docs/plans/power-budget-system.md](../power-budget-system.md). It should
land in small commits, but the steps are ordered so each commit can keep
tests green.

## Requirements (EARS)

- THE SYSTEM SHALL represent equipment enhancement as an optional integer
  from `0` to `9`, where `0` or missing means no displayed `+N`.
- WHEN applying enhancement to a weapon, THE SYSTEM SHALL add `+N`
  `damageBonus` and `+N` `accuracyBonus`.
- WHEN applying enhancement to armor, THE SYSTEM SHALL add `+N` `acBonus`
      only when the final base-plus-material `acBonus` is positive before
      enhancement, and add `+N` `evBonus` only when the final
      base-plus-material `evBonus` is positive before enhancement.
- WHEN applying enhancement to a shield, THE SYSTEM SHALL add `+N`
  `blockValue`.
- WHEN applying enhancement to accessories, THE SYSTEM SHALL reject or
  ignore the enhancement because rings and amulets have no base stats in
  v1.
- THE SYSTEM SHALL define data-driven enchantments with prefix/suffix
  placement, target constraints, range-gating fields, stat effects, and
  optional `powerModifier`.
- THE SYSTEM SHALL include suffix enchantments for STR, DEX, INT, CON,
  AGI, WIL, PER, and LCK that each grant `+1` while equipped.
- THE SYSTEM SHALL include a weapon-only `Vicious` prefix enchantment that
  increases `critMultiplier` by `0.25`.
- THE SYSTEM SHALL include a negative `Bulky` prefix enchantment that
  increases item weight by `50%` rounded up with minimum `+1`, and carries
  `powerModifier: -1`.
- WHEN computing item power, THE SYSTEM SHALL price enhancement through
  the actual stats it adds and price enchantments through their stat
  effects plus `powerModifier`.
- WHEN generating loot or enemy equipment from a target budget, THE
  SYSTEM SHALL consider material, base type, enhancement, and named
  enchantments on the same `P` axis.
- WHEN displaying a modified item, THE SYSTEM SHALL use the grammar
  `{prefix?} {material} {base type} {+N?} {suffix?}`.

## Build Order

### Step 1: Data model and registry

- [x] Add an `Enchantment` content type with `Gated` fields, placement,
      kind, target filters, stat bonuses, weight modifiers, and optional
      `powerModifier`.
- [x] Add `src/content/enchantments.ts` as pure data for the initial ten
      enchantments: eight attribute suffixes, `Vicious`, and `Bulky`.
- [x] Register enchantments through the centralized content registry and
      loader pattern; keep content files designer-friendly and side-effect
      free.
- [x] Extend equipment/item storage with `enhancement?: number` and
      `enchantmentIds?: string[]`, defaulting safely for old saves.
- [x] Unit tests: registry lookup, target filtering, validation defaults,
      and rejection of invalid enhancement values outside `0..9`.

**Gate:** data can be loaded, saved, and validated without affecting
existing generated items.

### Step 2: Item stat application and names

- [x] Add pure helpers that apply enhancement effects to generated weapon,
      armor, and shield stats.
- [x] Add pure helpers that apply enchantment stat bonuses and weight
      modifiers to an item template.
- [x] Preserve base fighter attributes; attribute enchantments must be
      temporary equipment-derived bonuses.
- [x] Add item display-name composition for prefix enchantments, material,
      base type, `+N`, and suffix enchantments.
- [x] Update `materialItem` or add a new modified-item builder that can
      construct enhanced/enchantable material items without changing the
      existing base-pair helper contract unexpectedly.
- [x] Unit tests: weapon `+N`, armor conditional AC/EV, shield `+N`,
      accessory no-op/rejection, `Vicious`, `Bulky`, and name ordering.

**Gate:** hand-built modified items have correct stats, names, and
weights.

### Step 3: Effective attributes

- [x] Add a shared helper for effective attributes that sums fighter base
      attributes and equipped attribute enchantments.
- [x] Use effective attributes in combat calculations that currently read
      raw fighter attributes for STR, DEX, AGI, and LCK.
- [x] Use effective attributes in derived HP/MP and regeneration paths as
      needed, without permanently mutating the fighter component.
- [x] Preserve missing HP/MP when equipment changes effective maxima so
      max-resource enchantments cannot be toggled for permanent healing.
- [x] Update UI projections that show player stats so equipment-derived
      attribute bonuses are visible and inspectable.
- [x] Unit tests: equipping `of Strength`, `of Dexterity`, `of Agility`,
      and `of Luck` changes the expected derived behavior while unequipped
      items do not.

**Gate:** attribute enchantments are real gameplay modifiers, not only
display text or power-budget entries.

### Step 4: Power-budget integration

- [x] Implement `pEnchantment(enchantment)` using stat weights plus
      `powerModifier`.
- [x] Implement enhancement power scoring from the concrete stats added
      to a specific `(BaseType, Material)` pair.
- [x] Update entity/item power helpers so equipped enhanced and enchanted
      items contribute to `P(entity)` and realized floor power.
- [x] Update tests for `pEquippable`, `pBaseTypeMaterial`, and
      `pFighterFromEntity` to cover enhancement and enchantments.

**Gate:** the dev power-budget overlay includes enhancement and
enchantment contributions in player, enemy, and loot totals.

### Step 5: Generator switchover

- [x] Add an enhanced item generator that fits `(baseType, material,
      enhancement, enchantments)` against a target `P`.
- [x] Depth-cap generated enhancement levels so early and mid-floor loot
      does not roll large `+N` values on low-stat items.
- [x] Keep `generateItemBase` available for tests or lower-level callers,
      but route loot and enemy equipment through the enhanced generator.
- [x] Filter enchantments by range gate, theme, category, slot, and base
      type before fit weighting.
- [x] Generate at most one positive named enchantment in v1, with optional
      curse support for `Bulky` when the generator accepts a drawback.
- [x] Switch floor loot rolls and enemy `equipEnemy` output to instantiate
      modified items.
- [x] Unit tests: deterministic generation, target fitting, depth gating,
      accessory enhancement exclusion, `Bulky` curse tradeoff, and enemy
      equipment integration.

**Gate:** floor loot and enemy gear can roll `+N` and named enchantments
while staying near budget.

### Step 6: Docs and tuning pass

- [x] Update [docs/gamedesign/material-system.md](../../gamedesign/material-system.md)
      to mention the two post-material modifier axes.
- [x] Update [docs/gamedesign/power-budget.md](../../gamedesign/power-budget.md)
      if the final implementation changes any formulas or generation
      order from this plan.
- [x] Update [docs/agent/README.md](../../agent/README.md) with any new
      testing commands, key files, or invariants discovered during
      implementation.
- [x] Playtest floor 1 and a deeper floor with the power-budget overlay,
      checking that generated `+N` values and named enchantments feel
      small compared with material/base identity.
- [x] Record tuning notes in this plan before moving it to `done/`.

**Gate:** docs match behavior, tests pass, and early generated items read
as flavorful rather than numerically explosive.

### Tuning Notes

- Browser smoke pass opened the DEV power-budget overlay on floor 1 and
      then descended through the real generator to floor 5.
- The first pass showed floor-5 loot could include `+7` on low-stat gear,
      so generated enhancements are now depth-capped at `ceil(floor / 2)`.
- A follow-up browser smoke pass after reload confirmed floor 5 generated
      items capped at `+3` while still producing combined names such as
      `Wood Helmet +3 of Perception`.
- Follow-up user playtesting found CON max-HP gear could be toggled as a
      healing loop. Equipment changes now preserve missing HP/MP across
      effective max changes.
- The same smoke pass confirmed generated names can combine material,
      base type, enhancement, suffix enchantment, and the `Bulky` prefix
      curse.

## Validation

- Run `npm run lint:fix`.
- Run `npm run build`.
- Run `npm test`.
- Add focused unit tests for each step before broad integration tests.
- Manually open the dev power-budget overlay and verify modified item
  power appears in realized totals.

## Out of Scope

- Elemental enchantments such as Flaming, Frost, or Shock.
- On-hit status effects and proc chains.
- Equipment identification, hidden curses, and cursed unequip locks.
- Multiple positive named enchantments on one item.
- Unique or legendary item authoring.
- Final difficulty tuning for all floors; this plan only proves the
  system and performs a first sanity pass.

## Risks and Mitigation

- **Risk:** enhancement levels dominate material/base identity.
  **Mitigation:** price the exact added stats and use depth/budget fit to
  control high `+N` frequency.
- **Risk:** attribute enchantments require many call-site updates.
  **Mitigation:** add a shared effective-attributes helper and migrate
  consumers through it instead of duplicating equipment summing logic.
- **Risk:** `Bulky` feels free if weight is not punishing enough.
  **Mitigation:** keep explicit `powerModifier: -1` for budget accounting
  and tune the value during playtest.
- **Risk:** generated names become noisy.
  **Mitigation:** v1 generates at most one positive named enchantment and
  uses short, stable name grammar.
