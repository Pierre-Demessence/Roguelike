---
status: draft
created: 2025-04-12
last-updated: 2025-04-12
depends-on: [expanded-attributes, equipment-system, race-class]
blocks: []
---

# Material × Base Type System

Decompose items into two orthogonal axes: **base type** (sword,
axe, helm, boots) defines the item category and shape, **material**
(wood, iron, steel, silver) defines the substance. Stats are
computed from the combination.

> **Depends on:** Expanded Attributes must land first — weapon
> properties (crit params, armor penetration, block bypass) and
> shield mechanics are defined there.
>
> **Save compatibility:** Pre-V1 — old saves can break freely.
> No migration needed.

## Design Reference

Source material: `docs/IDEA-BOX.md` ("Material × Base Type system"
entry), `docs/design/combat-attribute-system.md` (weapon properties,
shield mechanics, armor model).

## Core Concepts

### Base Type

Defines the item's category, shape, and base stats. Each type
belongs to one equipment slot and one item category.

| Property | Example |
|----------|---------|
| **Category** | weapon, armor, shield |
| **Slot** | mainHand, offHand, body, head, feet |
| **Base stats** | Damage dice, AC bonus, EV bonus |
| **Weapon properties** | baseCritChance, critMultiplier, armorPenFlat, blockBypass |
| **Shield properties** | blockChance, blockValue, maxBlocksPerTurn |
| **Visual identity** | Glyph character (/ for blades, ) for shields, [ for armor) |
| **Weight class** | light, medium, heavy |

Examples:

| Base Type | Category | Slot | Key Stats |
|-----------|----------|------|-----------|
| Dagger | weapon | mainHand | 1d4, crit 8%, ×1.5, blockBypass 30% |
| Sword | weapon | mainHand | 1d6, crit 5%, ×2.0 |
| Axe | weapon | mainHand | 1d8, crit 3%, ×2.5 |
| Mace | weapon | mainHand | 1d6, crit 3%, ×2.0, armorPenFlat 2 |
| War Pick | weapon | mainHand | 1d4, crit 4%, ×2.0, armorPenFlat 3 |
| Buckler | shield | offHand | blockChance 40%, blockValue 2, maxBlocks 1 |
| Kite Shield | shield | offHand | blockChance 30%, blockValue 4, maxBlocks 2 |
| Tower Shield | shield | offHand | blockChance 20%, blockValue 8, maxBlocks 3 |
| Robe | armor | body | AC 1, EV 0 |
| Chain Mail | armor | body | AC 4, EV -1 |
| Plate Armor | armor | body | AC 6, EV -3 |
| Leather Cap | armor | head | AC 1, EV 0 |
| Leather Boots | armor | feet | AC 0, EV 1 |

### Material

Defines the substance, modifying the base type's stats. Materials
have compatibility rules (not all materials work for all types).

| Property | Example |
|----------|---------|
| **Stat modifiers** | Damage +/-, AC +/-, weight mod |
| **Special bonuses** | Silver → bonus vs undead |
| **Depth gate** | Minimum floor depth to appear |
| **Visual identity** | Color (iron = gray, gold = yellow) |
| **Category compatibility** | Which item categories this material supports |

Examples:

| Material | Categories | Damage Mod | AC Mod | Special | Depth |
|----------|-----------|------------|--------|---------|-------|
| Wood | weapon, shield | -1 | - | - | 1 |
| Leather | armor | - | +0 | - | 1 |
| Iron | weapon, armor, shield | +0 | +0 | - | 1 |
| Steel | weapon, armor, shield | +1 | +1 | - | 3 |
| Silver | weapon | +0 | - | +50% vs undead | 4 |
| Bone | weapon, armor | -1 | -1 | Intimidate? | 2 |
| Mithril | weapon, armor, shield | +2 | +2 | No EV penalty | 8 |

### Stat Computation

Final item stats = base type stats modified by material:

```
finalDamageSides = baseType.damageSides        // dice stay standard (d4, d6, d8)
finalDamageBonus = (material.damageMod ?? 0)    // flat bonus added to roll result
finalAC          = baseType.acBonus + material.acMod
finalWeight      = baseType.weight × material.weightMultiplier
finalArmorPen    = baseType.armorPenFlat + (material.armorPenMod ?? 0)
finalBlockValue  = baseType.blockValue + (material.blockValueMod ?? 0)
```

**`material.damageMod` is a flat post-roll bonus, NOT a die-size
modifier.** A Steel Sword is displayed as "1d6+1" (not "1d7").
This preserves standard dice, makes display intuitive, and scales
consistently across weapon types.

Weapon properties like `baseCritChance`, `critMultiplier`,
`blockBypass` come from the base type and are NOT modified by
material (material affects the physical substance, not the weapon
technique).

### Two-Tier Compatibility

Materials define which item **categories** they support:

```
iron: [weapon, armor, shield]     // iron works for everything
leather: [armor]                   // leather only for armor
wood: [weapon, shield]             // wood for weapons and shields
silver: [weapon]                   // silver only for weapons
```

Optional per-type exclusions within a category:

```
wood: { categories: [weapon], exclude: ['mace'] }
// wood can be weapons, but not maces (a wood mace doesn't make sense)
```

### Visual Identity

- **Glyph character** comes from base type (/ for blades, ) for shields)
- **Glyph color** comes from material (iron = #888, steel = #bbb, silver = #ddf)
- **Display name** = `{Material} {BaseType}` → "Iron Sword", "Steel Axe"

### Depth Gating

Materials are depth-gated: wood/leather/iron appear early, steel
appears from floor 3+, mithril from floor 8+. This creates natural
item progression without explicit rarity tiers.

Combined with future enchantment system (IDEA-BOX):
`{Enchant?} {Material} {Type} {+N?}` → "Flaming Steel Sword +3"

## Interaction with Expanded Attributes

### Weapon properties (from attribute plan)

The expanded-attributes plan adds these weapon fields:

```typescript
baseCritChance: number;   // per base type
critMultiplier: number;   // per base type
armorPenFlat: number;     // per base type, material can modify
armorPenPercent: number;  // per base type (rare, maybe enchant-only)
blockBypass: number;      // per base type
```

These are defined by base type, not material. The material system
extends the existing `Equippable` component with material data.

### Shield properties (from equipment plan)

Shields are a distinct equipment category (not just "armor in offHand").
The equipment plan (`docs/plans/equipment-system.md`) defines
`ShieldStats` and the block mechanics. The material system provides
the stats:

- Base type defines shield archetype (buckler/kite/tower)
- Material modifies `blockValue`

### Armor (from attribute plan)

Armor = equipment only (CON gives HP, not DR). The material system
provides the armor values. No contradiction.

## Interaction with Race/Class System

### Enemy equipment (IDEA-BOX)

Enemies are race+class entities equipped with material×type items
scaled to floor difficulty. The material system provides the item
pool; the race/class system provides the entity:

```
Floor 1: Orc Warrior + Wood Sword + Leather Armor
Floor 5: Orc Warrior + Steel Sword + Chain Mail
Floor 10: Orc Warrior + Mithril Sword + Plate Armor + Enchant
```

### Race slot restrictions

Race slot restrictions (e.g., horns → no helmet) affect WHICH
material×type items an entity can equip, not the items themselves.

## Migration from Current System

The current prototype has hardcoded items:

| Current | New Representation |
|---------|-------------------|
| "Dagger" | Iron Dagger (base: dagger, material: iron) |
| "Short Sword" | Iron Short Sword |
| "Long Sword" | Iron Long Sword |
| "Wooden Shield" | Wood Buckler |
| "Iron Shield" | Iron Kite Shield |
| "Leather Armor" | Leather Chain Shirt (or just Leather Armor) |
| "Chain Mail" | Iron Chain Mail |

Current `armor()` and `weapon()` builders are replaced by a
single `item(baseType, material)` factory.

## Open Questions

1. **How many base types at launch?**
   Minimum viable: dagger, sword, axe, mace + buckler, kite shield
   - robe, chain mail, plate + cap, helm + boots. ~12 types?

2. **How many materials at launch?**
   Minimum: wood, leather, iron, steel, silver. 5 materials?

3. ~~**Shields — separate category or armor subcategory?**~~
   **Resolved:** Shields are a distinct category with `ShieldStats`
   (confirmed in design doc and equipment plan).

4. **Weight system — does it exist yet?**
   Material affects weight, but the weight/carry system doesn't
   exist. Include weight values now (for future use) or defer?

5. **Material stat modifiers — additive or multiplicative?**
   Additive is simpler (steel sword = 1d6+1 damage). Multiplicative
   is more dramatic (steel = 1.2× base damage). Additive preferred
   per IDEA-BOX ("prefer additive").

6. **How to handle "no material" items?**
   Consumables (potions, scrolls) have no material. Natural weapons
   (claws, bite) have no material. These bypass the material system.

7. **Item generation — how?**
   Pick base type → pick valid material (depth-gated) → compute
   stats. Or curated templates? Or both?

## Preliminary Changes

### Data model

```typescript
interface BaseType {
  id: string;
  name: string;
  category: 'weapon' | 'armor' | 'shield';
  slot: EquipmentSlot;
  glyph: string;
  weightClass: 'light' | 'medium' | 'heavy';
  // Weapon-specific
  damageDice?: number;
  damageSides?: number;
  accuracyBonus?: number;
  baseCritChance?: number;
  critMultiplier?: number;
  armorPenFlat?: number;
  armorPenPercent?: number;
  blockBypass?: number;
  // Armor-specific
  acBonus?: number;
  evBonus?: number;
  // Shield-specific
  blockChance?: number;
  blockValue?: number;
  maxBlocksPerTurn?: number;
}

interface Material {
  id: string;
  name: string;
  fgColor: string;
  categories: ('weapon' | 'armor' | 'shield')[];
  excludeTypes?: string[];    // base type IDs to exclude
  minDepth: number;
  damageMod?: number;         // additive to damage sides
  acMod?: number;             // additive to AC
  blockValueMod?: number;     // additive to shield block value
  weightMod?: number;         // multiplier
  armorPenMod?: number;       // additive to armor pen flat
  special?: Record<string, unknown>;  // future: bonus vs undead, etc.
}
```

### Files to create/modify

- `src/content/base-types.ts` — Base type definitions
- `src/content/materials.ts` — Material definitions
- `src/content/items.ts` — Rewrite: item factory using base type × material
- `src/components/equipment.ts` — Extend with shield stats, weapon
  properties, material reference
- `src/content/builders.ts` — Replace `weapon()`/`armor()` with
  `item(baseType, material)` factory
- `src/mechanics/combat.ts` — Read new weapon/shield properties

### Current Equippable component changes

The Equippable component restructuring is defined in the equipment
plan (`docs/plans/equipment-system.md`). The material plan adds:

- `material?: string` — material ID for display/logic
- `baseType?: string` — base type ID for display/logic

to whatever Equippable shape the equipment plan defines.

## Checklist

*Preliminary — will be updated after brainstorming.*

- [ ] Brainstorm and confirm: base type list, material list
- [ ] Design BaseType data model
- [ ] Design Material data model
- [ ] Design ShieldStats component
- [ ] Extend Equippable component
- [ ] Implement compatibility matrix
- [ ] Implement stat computation (baseType × material)
- [ ] Create base type definitions
- [ ] Create material definitions
- [ ] Rewrite item templates using base type × material
- [ ] Replace weapon()/armor() builders with item() factory
- [ ] Wire weapon properties into combat pipeline
- [ ] Wire shield stats into block mechanics
- [ ] Wire armor penetration into damage pipeline
- [ ] Implement depth gating for materials
- [ ] Update item display names ({Material} {BaseType})
- [ ] Update item glyph colors from material
- [ ] Tests
- [ ] Verify build + all tests pass
