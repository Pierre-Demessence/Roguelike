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

```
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
