# Enhancement and Enchantment System

> **Status:** design draft (2026-04-25). This document defines the
> first implementation slice for numeric item enhancements and named
> enchantments. It is meant to feed the active power-budget plan, not to
> replace it.

## Overview

The item system gets two separate modifier axes:

- **Enhancement**: a numeric `+N` refinement on compatible equipment,
  from `+1` to `+9` for now. It improves the item's normal combat stats.
- **Enchantment**: a named modifier such as `of Strength`, `Vicious`, or
  `Bulky`. Enchantments can add attributes, change item stats, or apply
  penalties.

These are independent from material and base type. A complete generated
item can therefore read like:

```text
Vicious Steel Long Sword +3 of Strength
Bulky Iron Kite Shield +1
Iron Ring of Luck
```

The intended identity stack is:

```text
{prefix enchantment?} {material} {base type} {+N?} {suffix enchantment?}
```

## Relationship to Existing Item Axes

The current material system already gives each item its base identity:

- Base type defines slot, category, glyph, and inherent stats.
- Material modifies base stats and weight.
- Generated display name is `{Material} {Base Type}`.

Enhancement and enchantment are applied after the material/base pair is
known. That order matters because some enhancement rules depend on the
final base-plus-material stats, especially armor evasion.

## Enhancements

Enhancement is the simple `+N` axis from the Idea Box. It represents
quality, refinement, sharpening, fitting, or reinforcement rather than a
special magical identity.

### Scale

- Valid authored range: `+1` through `+9`.
- `0` or missing means no enhancement and should not appear in the name.
- Random generation depth-caps enhancement levels with
  `ceil(floor / 2)`, clamped to `1..9`, so floor 1 can roll up to `+1`,
  floor 5 can roll up to `+3`, and deeper floors eventually reach `+9`.
- Negative enhancement is out of scope for v1. Curses are represented by
  named enchantments instead.

### Category Effects

| Category | Enhancement effect per `+1` | Notes |
|----------|-----------------------------|-------|
| Weapon | `+1 damageBonus`, `+1 accuracyBonus` | Applies to melee/ranged weapons using current weapon stats. |
| Armor | `+1 acBonus` only if final base-plus-material `acBonus > 0`; `+1 evBonus` only if final base-plus-material `evBonus > 0` | Enhancement improves stats the armor already has. |
| Shield | `+1 blockValue` | Block chance and max blocks stay base-type identity. |
| Accessory | No enhancement | Rings and amulets currently have no base combat stats to refine. |

The armor stat rule is intentionally conservative. A robe or armor piece
with positive AC gets sturdier when enhanced. Boots with positive EV get
more evasive. A neutral hat, cloak, or glove with `0 AC / 0 EV` does not
roll enhancement in v1, but it can still roll named enchantments.

#### Armor Evasion Decision

The chosen rule is:

```text
armor enhancement adds AC only when base-plus-material AC > 0
armor enhancement adds EV only when base-plus-material EV > 0
```

Always adding AC and EV would make enhancement easier to explain because
every armor piece would gain the same two stats. It would also make
neutral armor pieces such as hats, cloaks, and gloves feel more rewarding
when enhanced.

The downside is that it collapses armor identity. Boots would become both
evasive and armored, heavy armor would gradually buy away its evasion
weakness, and neutral utility pieces would become serious protection just
because they rolled a high `+N`. Over time that makes enhancement level
matter more than base type, which is the opposite of the material/base-
type design.

Restricting each stat to pieces that already have a positive value
preserves the tradeoff: evasive items get better at being evasive,
protective items get sturdier, and neutral utility items stay neutral.
The main cost is that armor enhancement does not have identical value
across all armor pieces. That is acceptable because the generator prices
the actual stat vector added by enhancement, not a generic enhancement
tier.

### Power Budget Integration

Enhancement has no standalone power formula. It mutates the same stat
vector that already feeds `P(item)`:

```text
P(enhancement) = P_stats(stats_added_by_+N)
```

For example, a `+3` weapon adds `+3 damageBonus` and `+3 accuracyBonus`,
so its contribution is priced by the existing `damageBonus` and
`accuracyBonus` weights.

Generation should treat enhancement as a small integer axis when fitting
an item to a target budget. The item generator can compare every legal
`(baseType, material, enhancement)` candidate and pick by fit weight.
Generated enhancement candidates are depth-capped separately from
validation so early and mid-floor loot cannot spend a budget gap on a
large `+N` that overwhelms base/material identity.

## Enchantments

Enchantment is the named modifier axis. Enchantments are data-driven and
range-gated like other generated content.

### Naming Placement

Each enchantment declares a placement:

- `prefix`: appears before the material name, such as `Vicious Iron Axe`.
- `suffix`: appears after the item, such as `Iron Axe of Strength`.

Attribute enchantments are suffixes. Adjectival or curse-like
enchantments can be prefixes. Future elemental enchantments such as
`Flaming` should be prefixes.

For v1, generation should pick at most one positive named enchantment per
item. The data model should allow multiple enchantment ids so future
items can support combinations such as a positive enchantment plus a
curse without another save/schema change.

### Allowed Targets

Each enchantment can constrain where it appears:

- Equipment categories: weapon, armor, shield, accessory.
- Equipment slots: body, head, main hand, ring, amulet, and so on.
- Specific base type ids when needed.

The generator filters enchantments by these constraints before using
budget fit. This proves the system can support both broad enchantments
and narrow equipment-type enchantments.

### Initial Enchantment Catalog

| Id | Display | Placement | Allowed items | Effect | Power |
|----|---------|-----------|---------------|--------|-------|
| `ofStrength` | of Strength | suffix | Any equipment | `+1 STR` while equipped | Attribute weight for STR |
| `ofDexterity` | of Dexterity | suffix | Any equipment | `+1 DEX` while equipped | Attribute weight for DEX |
| `ofIntelligence` | of Intelligence | suffix | Any equipment | `+1 INT` while equipped | Attribute weight for INT |
| `ofConstitution` | of Constitution | suffix | Any equipment | `+1 CON` while equipped | Attribute weight for CON |
| `ofAgility` | of Agility | suffix | Any equipment | `+1 AGI` while equipped | Attribute weight for AGI |
| `ofWillpower` | of Willpower | suffix | Any equipment | `+1 WIL` while equipped | Attribute weight for WIL |
| `ofPerception` | of Perception | suffix | Any equipment | `+1 PER` while equipped | Attribute weight for PER |
| `ofLuck` | of Luck | suffix | Any equipment | `+1 LCK` while equipped | Attribute weight for LCK |
| `vicious` | Vicious | prefix | Weapons only | `+0.25 critMultiplier` | Crit multiplier stat weight |
| `bulky` | Bulky | prefix | Weapons, armor, shields | Increase weight by 50%, rounded up, minimum `+1`; explicit `powerModifier: -1` | Negative enchantment |

The attribute names use full words in item names, even though code uses
short stat keys. This keeps item text readable: `Iron Amulet of
Intelligence`, not `Iron Amulet of INT`.

### Attribute Enchantments

Attribute enchantments apply only while the item is equipped. They should
feed any mechanic that asks for effective attributes:

- Combat modifiers such as STR damage, DEX accuracy, AGI evasion, and
  LCK crit chance.
- HP/MP maximums and regeneration once derived attributes are recomputed.
- Future PER-driven FOV, trap detection, item identification, and magic
  systems.

Implementation should avoid permanently mutating the fighter's base
attributes. Equipment bonuses are temporary derived state.

When an equipment change alters derived max HP or max MP, current HP/MP
preserves the missing amount. For example, a character missing `5 HP`
before equipping `of Constitution` remains missing `5 HP` after the max
HP increase, and loses that temporary capacity again when unequipping.
This prevents max-resource enchantments from becoming permanent healing
loops while keeping full-health characters full.

### Weapon-Only Proof Enchantment

`Vicious` is the first narrow-target enchantment. It exists to prove that
the system can filter by item category and modify weapon-only stats.

Effect:

```text
weapon.critMultiplier += 0.25
```

This is intentionally small. It improves critical damage without
changing crit chance, preserving each weapon base type's normal crit
identity.

### Negative Proof Enchantment

`Bulky` is the first negative enchantment. It increases item weight and
therefore interacts with the existing encumbrance system.

Effect:

```text
item.weight = item.weight + max(1, ceil(item.weight * 0.5))
powerModifier = -1
```

The explicit negative `powerModifier` is required because item weight is
currently assigned a `0` weight in the power table. Gameplay still feels
the extra weight through encumbrance, but the budget system needs a
negative scalar so cursed rolls can trade a drawback for stronger stats.

Accessories are excluded from `Bulky` in v1. Their current weight is `0`,
and a bulky ring reads less clearly than bulky armor, shields, or
weapons.

## Data Shape

The eventual code can use a data shape like this:

```typescript
type EnchantmentPlacement = 'prefix' | 'suffix';

interface Enchantment {
  id: string;
  name: string;
  placement: EnchantmentPlacement;
  kind: 'boon' | 'curse';
  minD?: number;
  maxD?: number;
  spawnWeight?: number;
  themes?: string[];
  allowedCategories?: BaseTypeCategory[];
  allowedSlots?: EquipmentSlot[];
  allowedBaseTypeIds?: string[];
  attributeBonuses?: Partial<Attributes>;
  weaponStatBonuses?: Partial<WeaponStats>;
  armorStatBonuses?: Partial<ArmorStats>;
  shieldStatBonuses?: Partial<ShieldStats>;
  weightMultiplierAdd?: number;
  weightFlatAdd?: number;
  powerModifier?: number;
}
```

This is a design sketch, not a mandatory exact interface. The important
constraints are that enchantments are content data, target-filterable,
range-gated, and priced by the same `P` model as the rest of generation.

## Generation Policy

Generation should happen in this order:

1. Pick a material/base pair that is legal for the floor and theme.
2. Pick an enhancement level from `0` to the current allowed maximum.
3. Pick zero or one positive named enchantment if it helps fit the
   target budget.
4. Optionally pick one curse when the generator wants a high-stat item
   with a drawback.
5. Build the final item name from prefix, material, base type,
   enhancement, and suffix.

Enhancements can carry most of the numeric scaling. Enchantments should
stay small and flavorful at first. A single `+1` attribute or a `+0.25`
critical multiplier tweak is enough to make the item interesting without
letting named enchantments dominate material and base type.

## Out of Scope for V1

- Elemental damage such as Flaming, Frost, or Shock.
- On-hit procs such as poison, lifesteal, stun, or explosion.
- Unidentified equipment, cursed unequip locks, and identify logic.
- Multiple positive named enchantments on one item.
- Negative enhancement levels such as `-1`.
- Unique or legendary item overrides.

## Implementation Implications

This design maps directly onto the unfinished sections of the active
[Power Budget & Difficulty-Driven Generation](../plans/power-budget-system.md)
plan:

- Step 4b should add the enchantment registry and item enchantment ids.
- Step 4c should add the `+N` enhancement axis and switch loot rolls to
  the enhanced item generator.
- Step 5 enemy equipment should use the same generator, so enemy gear and
  floor loot obey the same budget rules.

The power-budget overlay should eventually include item enhancement and
enchantment power in realized loot/enemy-equipment totals.

## Resolved Draft Decisions

- Armor enhancement adds AC only when the final base-plus-material AC is
  positive, and adds EV only when the final base-plus-material EV is
  positive.
- Randomly generated enhancement levels are depth-capped separately from
  validation.
- `Vicious` is accepted as the first weapon-only crit-damage
  enchantment name.
- `Bulky` is accepted as the first negative enchantment, using `+50%`
  item weight rounded up with a minimum `+1`, plus explicit
  `powerModifier: -1` for power-budget accounting.
