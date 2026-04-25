# Material × Base Type System

## Overview

Items are decomposed into two orthogonal axes:

- **Base Type** (`src/content/base-types.ts`): defines category, slot, glyph,
  base stats, and allowed materials. 22 types across 4 categories (weapon,
  armor, shield, accessory).
- **Material** (`src/content/materials.ts`): defines substance, color, stat
  modifiers, and compatible categories. 6 materials (wood, cloth, bone,
  leather, iron, steel).

## Stat Computation

```text
weapon.damageBonus = material.damageMod
armor.acBonus      = baseType.acBonus + material.acMod
armor.evBonus      = baseType.evBonus + material.evMod
shield.blockValue  = baseType.blockValue + material.blockValueMod
```

Shields are **block-only** — they have no AC or EV bonuses.

## Compatibility

Dual check: `material.categories.includes(baseType.category) && baseType.materials.includes(material.id)`.
The material defines broad categories; the base type lists specific allowed materials.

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

## Current Materials

| Material | Categories |
|----------|-----------|
| Wood | Weapon, Shield |
| Cloth | Armor |
| Bone | Weapon, Armor |
| Leather | Armor |
| Iron | Weapon, Armor, Shield |
| Steel | Weapon, Armor, Shield |
