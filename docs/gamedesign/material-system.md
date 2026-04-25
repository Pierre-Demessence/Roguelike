# Material × Base Type System

## Overview

Items are decomposed into two orthogonal axes:

- **Base Type** (`src/content/base-types.ts`): defines structural category,
  slot, glyph, base stats, gameplay tags, and accepted material fabrication
  tags. 22 types across 4 structural categories (weapon, armor, shield,
  accessory).
- **Material** (`src/content/materials.ts`): defines substance, color, stat
  modifiers, gameplay tags, and compatible base fabrication tags. 24 materials
  across light, medium, and heavy material groups.

## Stat Computation

```text
weapon.damageBonus = material.damageMod
armor.acBonus      = baseType.acBonus + material.acMod
armor.evBonus      = baseType.evBonus + material.evMod
shield.blockValue  = baseType.blockValue + material.blockValueMod
```

Shields are **block-only** — they have no AC or EV bonuses.

## Compatibility

Current implementation:

```typescript
if (baseType.blockedMaterialIds?.includes(material.id)) return false;
if (baseType.allowedMaterialIds?.includes(material.id)) return true;
return baseType.materialTags.some(tag => material.compatibleBaseTags.includes(tag));
```

The structural `baseType.category` remains coarse and drives stat building,
power scoring, and broad filters. Material/base pairing is driven by explicit
fabrication tags such as `armor.light`, `weapon.short-blade`, and
`shield.rigid`. Future class, skill, UI, and enchantment filters can query
effective gameplay tags from `effectiveItemTags(baseType, material)`.

See
[Material Compatibility Taxonomy](research/material-compatibility-taxonomy.md)
for the research and decision rationale.

## Item Generation

`materialItem(baseTypeId, materialId)` in `src/content/builders.ts` validates
compatibility, computes final stats, and returns an `EntityTemplate`.
Display name = `{Material} {BaseType}` (e.g. "Iron Long Sword").
Glyph color from material, glyph char from base type.

`materialItem(baseTypeId, materialId, modifiers)` can also apply the two
post-material modifier axes from
[Enhancement and Enchantment System](enhancement-enchantment-system.md):

- **Enhancement** (`+N`) refines existing positive base-plus-material stats.
- **Enchantment** adds named prefix/suffix modifiers such as `Vicious`,
  `Bulky`, or `of Strength`.

The final display grammar is `{Prefix?} {Material} {Base Type} {+N?}
{Suffix?}`.

Consumables (potions) bypass the material system and stay in `src/content/items.ts`.
