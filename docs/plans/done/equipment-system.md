---
status: done
created: 2025-04-12
last-updated: 2025-04-13
depends-on: [expanded-attributes]
blocks: []
---

# Equipment System

Comprehensive plan for how items are equipped, unequipped, and
affect entity stats. Covers equipment slots, stat requirements,
two-handed weapons, shield mechanics, and the full equip/unequip
pipeline.

> **Depends on:** Expanded Attributes (8-stat model, combat formulas).
> **Interacts with:** Material System (provides items with stats),
> Race/Class (slot restrictions from race traits).
>
> **Save compatibility:** Pre-V1 — old saves can break freely.
> No migration needed.

## Design Reference

- `docs/design/combat-attribute-system.md` — combat pipeline, shield
  mechanics, weapon properties
- `docs/plans/material-system.md` — item creation (base type × material)
- `docs/plans/race-class.md` — slot restrictions from racial traits
- `docs/IDEA-BOX.md` — dual wielding, amulets/rings, shield bash

## Current State

5 equipment slots, simple equip/unequip:

```typescript
// src/components/equipment.ts
EquipmentSlot: body | feet | head | mainHand | offHand

// src/components/inventory.ts
Equipment: { slots: Record<EquipmentSlot, EntityId | null> }

// Equippable component on the item entity
Equippable: { slot, weaponStats?, armorStats? }
```

- No stat requirements
- No two-handed weapons
- Shields are just armor in the offHand slot
- No block mechanics
- `computeCombatStats()` sums all equipped items' armorStats

## Equipment Slots

### Expanded slot inventory

| Slot | Current | Category | Notes |
|------|---------|----------|-------|
| `mainHand` | ✅ | Weapon / Shield | Primary weapon |
| `offHand` | ✅ | Shield / Weapon | Shield, or second weapon (dual wield) |
| `body` | ✅ | Armor | Chest armor |
| `head` | ✅ | Armor | Helmets, caps |
| `feet` | ✅ | Armor | Boots |
| `hands` | ❌ new | Armor | Gloves, gauntlets |
| `cloak` | ❌ new | Armor/Accessory | Cloaks, capes |
| `ring1` | ❌ new | Accessory | Ring slot 1 |
| `ring2` | ❌ new | Accessory | Ring slot 2 |
| `amulet` | ❌ new | Accessory | Necklaces, amulets |

**10 slots total.** Belt excluded for now (inventory expansion
is a separate system).

Accessories (rings, amulets) provide passive stat bonuses or
special effects. They don't have armor/weapon stats — they have
their own effect model (future, can start with flat stat bonuses).

### Slot categories

| Category | Stats Model | Slots |
|----------|------------|-------|
| **Weapon** | `WeaponStats` | mainHand, offHand (dual wield) |
| **Shield** | `ShieldStats` | offHand |
| **Armor** | `ArmorStats` | body, head, feet, hands, cloak |
| **Accessory** | `AccessoryStats` (future) | ring1, ring2, amulet |

## Two-Handed Weapons

Some weapons require both hands, occupying mainHand AND offHand:

```typescript
interface WeaponStats {
  // ... existing fields
  twoHanded: boolean;  // if true, blocks offHand slot
}
```

**Equip rules:**

- Equipping a two-handed weapon auto-unequips the offHand item
- Equipping an offHand item (shield or weapon) auto-unequips a
  two-handed mainHand weapon
- UI should show the offHand slot as "locked" when a two-handed
  weapon is equipped

**Examples:**

- Greatsword: two-handed, high damage dice
- Greataxe: two-handed, high crit multiplier
- Longbow (future ranged): two-handed

Two-handed weapons trade shield defense for higher damage output.
This is a meaningful build choice.

## Dual Wielding

When a one-handed weapon is in the offHand slot:

- Entity makes TWO attack rolls per turn (one per weapon)
- Split accuracy penalty: -2 main hand, -4 off hand
- DEX reduces the penalty: each penalty reduced by `floor(DEX_mod / 2)`
  (minimum penalty of 0)
- Each attack resolves independently through the damage pipeline
- Block checks are skipped (no shield) but both attacks can crit

## Shield Mechanics

Shields are a distinct equipment category (not just "armor in offHand").

### ShieldStats (from combat design doc)

```typescript
interface ShieldStats {
  blockChance: number;      // % chance to block each attack
  blockValue: number;       // flat damage absorbed per block
  maxBlocksPerTurn: number; // buckler:1, kite:2, tower:3
  acBonus?: number;         // minor passive AC (some shields)
  evBonus?: number;         // EV penalty for heavy shields
}
```

### Per-turn block tracking

Each shielded entity tracks `blocksRemaining` per turn.
Reset at the start of each turn.

**Decision:** Store as a transient field on the Fighter component:
`blocksRemaining: number`. The **combat system** resets it at the
start of each entity's turn (inside the turn processing loop, before
attack resolution). This keeps it co-located with other combat state
and avoids a separate component for a single number.

```typescript
// In Fighter component
blocksRemaining: number;  // set from shield.maxBlocksPerTurn each turn
```

## Stat Requirements

Certain equipment requires minimum attribute values to equip:

```typescript
interface EquipRequirements {
  str?: number;  // heavy armor, heavy weapons
  dex?: number;  // rapier, finesse weapons
  int?: number;  // magic staves (future)
  agi?: number;  // light armor (for maximum EV bonus)
}
```

Examples:

- Plate Armor: STR 14 required
- Chain Mail: STR 12 required
- Rapier: DEX 12 required
- Greatsword: STR 14 required (two-handed)
- Robes: no requirement
- Buckler: no requirement
- Tower Shield: STR 14 required

**Enforcement point:** Check at equip-time. If requirements not met,
reject the action and display a message. Stat changes (debuffs,
curses) after equipping do NOT force unequip — the item stays but
may function at reduced effectiveness (future, or just stays equipped).

This combines with race slot restrictions (from race/class plan):
both are checked at equip-time.

## Equip/Unequip Pipeline

Full flow when a player equips an item:

```
1. VALIDATE
   - Is the item in the entity's inventory?
   - Does the entity have the required slot?
     (check race slot restrictions)
   - Does the entity meet stat requirements?
   - If two-handed weapon: is offHand clear? (or auto-unequip)
   - If offHand item: is mainHand a two-handed weapon? (or auto-unequip)

2. UNEQUIP current item in target slot (if occupied)
   - Remove from equipment.slots[slot]
   - Add back to inventory
   - Recalculate derived stats

3. EQUIP new item
   - Remove from inventory
   - Set equipment.slots[slot] = itemEntityId
   - If two-handed: also set equipment.slots[offHand] = null (mark locked)
   - Recalculate derived stats

4. SIDE EFFECTS
   - Emit EquipEvent / UnequipEvent (future: for cursed items, set bonuses)
   - Update UI
```

### Derived stat recalculation

When equipment changes, `computeCombatStats()` must be re-run.
This includes:

- AC from all equipped armor
- EV from all equipped armor (including penalties)
- Weapon stats (from mainHand, or both hands for dual wield)
- Shield stats (from offHand, if shield)
- Block state (maxBlocksPerTurn from shield)
- Any accessory bonuses (future)

Currently this happens lazily (computed when needed). Could move
to recompute-on-change if performance matters.

## Component Changes

### Equipment slots enum

```typescript
export const EquipmentSlot = {
  MainHand: 'mainHand',
  OffHand: 'offHand',
  Body: 'body',
  Head: 'head',
  Feet: 'feet',
  Hands: 'hands',
  Cloak: 'cloak',
  Ring1: 'ring1',
  Ring2: 'ring2',
  Amulet: 'amulet',
} as const;
```

### Equippable component

```typescript
interface Equippable {
  slot: EquipmentSlot;
  weaponStats?: WeaponStats;
  armorStats?: ArmorStats;
  shieldStats?: ShieldStats;
  requirements?: EquipRequirements;
}
```

`twoHanded` lives on `WeaponStats` (not duplicated on Equippable).

### Equipment component

```typescript
interface Equipment {
  slots: Record<EquipmentSlot, EntityId | null>;
}
```

Expands from 5 to 10 slots. All new slots default to `null`.

## Open Questions

1. ~~**Accessory stats — how do rings/amulets work?**~~
   **Resolved:** Accessories (rings, amulets) are empty slots for now.
   Items exist but do nothing. Enchantment system ("of Might" +2 STR)
   will add stat bonuses later.

2. ~~**Dual wield accuracy penalty — how much?**~~
   **Resolved:** Split penalty: -2 main hand, -4 off hand.
   DEX reduces the penalty by `floor(DEX_mod / 2)`.
   Two attacks per turn, each through full damage pipeline.
   No block check (no shield).

3. ~~**Equipment degradation — include now?**~~
   **Deferred:** Not in this plan.

4. ~~**Cursed items — include now?**~~
   **Deferred:** Not in this plan.

5. ~~**Set bonuses — include now?**~~
   **Deferred:** Not in this plan.

6. ~~**Stat debuff after equip — force unequip or reduced effectiveness?**~~
   **Resolved:** Nothing happens. Item stays equipped. Only checked
   at equip time.

7. ~~**Block state storage — component or transient?**~~
   **Resolved:** Transient field on Fighter component. Combat system
   resets it at the start of each entity's turn.

## Interaction with Other Plans

### Expanded Attributes

- Equipment plan defines HOW weapon/shield stats are used in combat
- Attribute plan defines the FORMULAS that use those stats
- No duplication: attribute plan adds the fields, equipment plan
  defines the equip/unequip flow and validation

### Material System

- Material plan defines HOW items are created (base type × material → stats)
- Equipment plan defines HOW those items are equipped
- The Equippable component is shared: material plan populates it,
  equipment plan reads it
- ShieldStats is defined here, populated by material plan

### Race/Class

- Race slot restrictions feed into equip-time validation (step 1)
- Race plan defines WHICH slots are restricted
- Equipment plan defines HOW restrictions are enforced

## Checklist

- [x] Brainstorm and confirm: new slots, accessory model, dual wield penalty
- [x] Add ShieldStats to Equippable component (done in expanded-attributes)
- [x] Add twoHanded flag to WeaponStats (done in expanded-attributes)
- [x] Implement per-turn block tracking and reset (done in expanded-attributes)
- [x] Wire shield stats into combat pipeline (done in expanded-attributes)
- [x] Expand EquipmentSlot enum (5 → 10)
- [x] Expand Equipment component and deserializer for new slots
- [x] Update player template with 10 slots
- [x] Add EquipRequirements to Equippable component
- [x] Implement equip-time validation (stat requirements)
- [x] Implement two-handed weapon equip/unequip logic
- [x] Implement dual-wield attack resolution (-2 main, -4 off, DEX reduces)
- [x] Update computeCombatStats for 10 slots + dual wield
- [x] Create placeholder Ring and Amulet items (no stats)
- [x] Update equip/unequip UI for new slots
- [x] Tests: equip validation, two-handed, dual wield, block tracking
- [x] Verify build + all tests pass
