# Weight System

> Merges IDEA-BOX items:
>
> - **Inventory capacity** (Short) — Maximum item count / weight in
>   inventory; excess requires drop/leave
> - **Material × Base Type: weight** (deferred) — `finalWeight =
>   baseType.weight × material.weightMultiplier` (planned but not
>   implemented in the material system)
>
> Related design references:
>
> - `docs/plans/done/material-system.md` — stat computation formula
>   already includes `finalWeight` as a deferred field
> - `docs/gamedesign/combat/attributes.md` — STR feeds into "carry
>   weight, heavy weapon/armor requirements"
> - IDEA-BOX: "Armor degradation" and "Hunger clock" could interact
>   with weight in the future but are out of scope here

## Overview

Give every item a numeric **weight** value. Equipment weight derives
from `baseType.weight × material.weightMod`. Consumables and
accessories have flat weight. Each entity has a **carry capacity**
derived from STR. Exceeding capacity applies escalating
**encumbrance** penalties. The player can see current/max weight in
the inventory panel.

## Requirements (EARS)

| # | Requirement |
|---|-------------|
| R1 | THE SYSTEM SHALL assign a numeric `weight` property (≥ 0) to every item entity. |
| R2 | WHEN a material item is built, THE SYSTEM SHALL compute its weight as `baseType.weight × material.weightMod`. |
| R3 | WHEN an item has no material (consumables, standalone items), THE SYSTEM SHALL use a flat weight value defined in its template. |
| R4 | THE SYSTEM SHALL compute an entity's **total carried weight** as the sum of weights of all items in its inventory plus all equipped items. |
| R5 | THE SYSTEM SHALL compute an entity's **carry capacity** as `BASE_CARRY + STR_modifier × CARRY_PER_STR`. |
| R6 | WHILE an entity's carried weight exceeds its carry capacity, THE SYSTEM SHALL apply encumbrance penalties (details in Design). |
| R7 | IF the player attempts to pick up an item that would exceed a hard weight ceiling (e.g. 2× carry capacity), THE SYSTEM SHALL prevent the pickup and display a message. |
| R8 | WHEN the player opens the inventory panel, THE SYSTEM SHALL display current carried weight and carry capacity (e.g. `42 / 80 lbs`). |
| R9 | THE SYSTEM SHALL display item weight in item tooltips. |
| R10 | WHEN an enemy entity is created, THE SYSTEM SHALL compute its carry capacity using the same formula as the player. |

## Current State (what exists)

- **BaseType** — no `weight` field
- **Material** — no `weightMod` field (design doc planned it as
  `weightMultiplier` but never added)
- **Inventory** — simple `EntityId[]` array, no capacity tracking
- **Equipment** — `Record<EquipmentSlot, EntityId | null>`, no weight
  awareness
- **ItemInfo** (`src/components/item-info.ts`) — universal item
  marker present on ALL items (equipment, consumables, junk,
  currency). Fields: `category: ItemCategory`, `description?`.
  Registered as `world.itemInfos`. No weight field yet.
- **ItemEffect** (`itemEffects` store) — consumable effects (heal,
  etc.), separate from ItemInfo. Only on usable items.
- **Equippable** — slot + weapon/armor/shield stats + requirements.
  No weight field.
- **STR attribute** — exists on all entities, modifier formula is
  `stat - 10`; documented to feed carry weight but nothing
  implements it yet

## Design

### Weight Data Model

#### BaseType additions

```ts
interface BaseType {
  // ... existing fields
  weight: number;  // base weight in abstract units (lbs or "weight units")
}
```

Proposed base weights (tunable):

| Base Type | Weight | Rationale |
|-----------|--------|-----------|
| Dagger | 2 | Light one-hander |
| Long Sword | 4 | Standard weapon |
| War Axe | 5 | Heavy one-hander |
| Club | 3 | Simple, wooden |
| Mace | 5 | Metal head |
| Greatsword | 8 | Two-handed |
| Battleaxe | 9 | Two-handed, heavy |
| Great Mace | 10 | Heaviest weapon |
| Buckler | 3 | Small shield |
| Kite Shield | 6 | Medium shield |
| Tower Shield | 12 | Massive shield |
| Robe | 3 | Light cloth |
| Armor (body) | 10 | Standard body armor |
| Hat | 1 | Light headwear |
| Helmet | 4 | Metal headwear |
| Boots | 2 | Light footwear |
| Greaves | 4 | Heavy footwear |
| Cloak | 2 | Light back slot |
| Gloves | 1 | Light handwear |
| Gauntlets | 3 | Heavy handwear |
| Ring | 0 | Negligible |
| Amulet | 0 | Negligible |

#### Material additions

```ts
interface Material {
  // ... existing fields
  weightMod: number;  // multiplier (1.0 = no change)
}
```

Proposed multipliers:

| Material | weightMod | Rationale |
|----------|-----------|-----------|
| Wood | 0.6 | Lightest structural material |
| Cloth | 0.4 | Very light |
| Bone | 0.7 | Light but solid |
| Leather | 0.5 | Light flexible material |
| Iron | 1.0 | Baseline metal |
| Steel | 1.1 | Slightly heavier than iron |

Future materials (when added): Mithril → 0.5 (light metal),
Silver → 1.0, Gold → 1.5 (decorative, heavy).

#### Consumable / standalone items

All items already have an `ItemInfo` component. Weight is added
directly to that interface (see "Where Weight Lives" below).

Health Potion → weight 1. Junk items → weight 1. Future items
assigned individually via the builder.

### Weight Computation

For material items (in builders.ts):
```
finalWeight = Math.max(1, Math.round(baseType.weight × material.weightMod))
```

Minimum weight of 1 ensures no item is truly weightless (except
accessories explicitly set to 0).

### Carry Capacity

```
carryCapacity = BASE_CARRY + modifier(STR) × CARRY_PER_STR
```

Proposed constants (tunable):
- `BASE_CARRY = 60` — a STR-10 entity can carry 60 units
- `CARRY_PER_STR = 5` — each STR point above/below 10 adds/removes 5

Example: STR 14 → capacity = 60 + 4×5 = 80. STR 8 → 60 + (-2)×5 = 50.

Race modifiers (future): certain races could add a flat carry bonus.

### Encumbrance Tiers

| Tier | Condition | Effect |
|------|-----------|--------|
| **Unencumbered** | weight ≤ 100% capacity | No penalty |
| **Burdened** | weight > 100% capacity | Speed penalty (future AP cost +25%), -1 EV |
| **Strained** | weight > 133% capacity | Speed penalty +50%, -3 EV, -1 accuracy |
| **Overloaded** | weight > 166% capacity | Cannot move. Can only drop items or wait |
| **Hard ceiling** | weight > 200% capacity | Cannot pick up more items |

> Note: Speed penalties are placeholders for when the AP/speed
> system is implemented. Until then, encumbrance only affects
> EV/accuracy and the movement lock at Overloaded.

### Where Weight Lives

**`ItemInfo`** is present on every item entity (equipment,
consumables, junk, currency). Add `weight: number` directly to
the `ItemInfo` interface:

```ts
export interface ItemInfo {
  category: ItemCategory;
  description?: string;
  weight: number;  // in abstract weight units
}
```

This avoids splitting weight across multiple components. Every
builder already sets `itemInfos`, so adding `weight` there is a
single touch point per builder. `getTotalWeight()` queries
`world.itemInfos` for all inventory + equipped entity IDs.

### UI Changes

1. **Inventory panel** — add a weight bar or text: `Weight: 42 / 80`
   with color coding (green → yellow → red by tier).
2. **Item tooltips** — append `Weight: 4` to the stat block.
3. **Pickup message** — if burdened: `"You pick up the Iron Greatsword.
   You are burdened."` If blocked: `"That would be too heavy to carry."`
4. **Status panel** — show encumbrance tier if non-zero.

### Serialization

`weight` is a primitive number on existing components — no new
component store needed. Existing serialization handles it
automatically. Save version bump for migration (add default weight
to pre-weight items).

### Migration

Items saved before the weight system need a migration that assigns
default weights. Strategy:
- Equipment: look up baseType + material from entity name or
  materialId on Renderable, recompute weight.
- Consumables: assign known defaults by item template ID.
- Fallback: assign weight 1 for any unrecognized item.

## Tasks

- [x] **T1: Add `weight` to BaseType interface and assign values to all 22 base types**
  - File: `src/types/material.ts`, `src/content/base-types.ts`
  - Outcome: Every base type has a numeric weight

- [x] **T2: Add `weightMod` to Material interface and assign values to all 6 materials**
  - File: `src/types/material.ts`, `src/content/materials.ts`
  - Outcome: Every material has a weight multiplier

- [x] **T3: Add `weight` field to `ItemInfo` interface**
  - File: `src/components/item-info.ts`
  - Outcome: All item entities carry a weight value via ItemInfo;
    update serialization/deserialization to handle `weight`

- [x] **T4: Compute and set weight in material item builders**
  - File: `src/content/builders.ts`
  - Outcome: `materialItem()` sets `weight` on `itemInfos` using
    `baseType.weight × material.weightMod`

- [x] **T5: Set weight on consumable builder**
  - File: `src/content/builders.ts`, `src/content/items.ts`
  - Outcome: Consumables have a flat weight value

- [x] **T6: Implement carry capacity calculation**
  - File: new utility or `src/mechanics/weight.ts`
  - Outcome: `getCarryCapacity(entity)` returns capacity from STR;
    `getTotalWeight(entity)` sums inventory + equipment weights;
    `getEncumbranceTier(entity)` returns current tier

- [x] **T7: Enforce weight limits on item pickup**
  - File: `src/systems/player-action.ts` (pickup action handler)
  - Outcome: Pickup blocked at hard ceiling; burdened message shown
    when crossing tier thresholds

- [x] **T8: Apply encumbrance penalties**
  - File: combat/evasion calculation, accuracy calculation
  - Outcome: EV and accuracy reduced per encumbrance tier

- [x] **T9: Display weight in inventory panel**
  - File: inventory panel UI component
  - Outcome: `Weight: X / Y` with color by tier

- [x] **T10: Display weight in item tooltips**
  - File: tooltip rendering code
  - Outcome: Item weight shown in tooltip stat block

- [x] **T11: Save migration for pre-weight items**
  - File: `src/persistence/migrations.ts`
  - Outcome: Not needed — `ItemInfo.deserialize` defaults weight to 0
    for old saves; SAVE_VERSION remains 0 (PRE-V1)

- [x] **T12: Unit tests**
  - Files: new test files
  - Outcome: Tests for weight computation, carry capacity,
    encumbrance tier, pickup blocking, migration

## Open Questions

1. **Weight unit name** — display as "lbs", "wt", or just a number?
   Leaning toward unitless for fantasy flavor.
2. **Drop-on-overload** — if encumbrance is applied mid-game (e.g.
   STR debuff reduces capacity), should the game force item drops
   or just lock movement?
3. **Stacking** — if stackable items are added later (arrows, coins),
   weight should be per-unit × stack count. Not in scope now but
   the model should not preclude it.
4. **Enemy encumbrance** — should enemies also be affected by
   encumbrance, or only use capacity for spawn-time equipment
   budgets? Full encumbrance on enemies adds complexity.
5. **Accessory weight** — rings and amulets at weight 0 means they're
   "free". Should magical/heavy accessories (gold ring, heavy amulet)
   have nonzero weight later?

## Confidence Assessment

**Score: 82% (Medium)**

- Precedent: weight formula already designed in material-system plan
- STR → carry capacity is well-documented in attributes design
- Main uncertainty: encumbrance penalty tuning (EV/accuracy values)
  and interaction with the future speed/AP system
- Approach: implement core weight data + carry capacity first (T1–T6),
  validate with tests, then layer on enforcement and UI (T7–T12)
