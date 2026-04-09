# Equipment System with Stats & Dice Combat

## Game Design

### Attributes

D&D-style: `modifier = floor((attribute - 10) / 2)`

| Attribute | Abbr | Start | Mod | Effect |
|-----------|------|-------|-----|--------|
| Strength | STR | 12 | +1 | +HP, +melee damage |
| Dexterity | DEX | 12 | +1 | +accuracy, +evasion |
| Intelligence | INT | 10 | +0 | +MP (future magic) |

### Resource Pools

| Pool | Formula | Starting |
|------|---------|----------|
| HP | 20 + STR_mod × 5 | 25 |
| MP | 10 + INT_mod × 5 | 10 |

### Defensive Stats

| Stat | Full Name | Formula |
|------|-----------|---------|
| AC | Armor Class | Sum of equipment AC bonuses |
| EV | Evasion Value | 10 + DEX_mod + equipment EV bonuses |

### Equipment Slots

| Slot | Typical Items |
|------|--------------|
| Main Hand | Swords, daggers |
| Off Hand | Shields |
| Body | Leather armor, chain mail |
| Head | Caps, helms |
| Feet | Boots |

### Combat Resolution (dice-based, 2 phases)

**Phase 1 — Hit Roll**

- Roll: `1d20 + DEX_mod + weapon_accuracy`
- Target: defender's **EV**
- Roll >= EV → **Hit**, otherwise **Miss**

**Phase 2 — Damage Roll** (on hit only)

- Roll: `weapon_damage_dice + STR_mod`
- Subtract defender's **AC**
- Minimum **1 damage** on any hit
- Example: Long Sword (1d8) + STR_mod(+1) = rolls 5 = 6 total, minus AC 2 = **4 damage**

### Item Catalog

**Weapons** (Main Hand):

| Item | Damage | Accuracy | Glyph |
|------|--------|----------|-------|
| Dagger | 1d4 | +2 | `/` |
| Short Sword | 1d6 | +0 | `/` |
| Long Sword | 1d8 | +0 | `/` |

**Shields** (Off Hand):

| Item | AC | EV | Glyph |
|------|----|----|-------|
| Wooden Shield | +1 | +0 | `)` |
| Iron Shield | +2 | -1 | `)` |

**Body Armor**:

| Item | AC | EV | Glyph |
|------|----|----|-------|
| Leather Armor | +2 | +0 | `[` |
| Chain Mail | +4 | -1 | `[` |

**Head**:

| Item | AC | EV | Glyph |
|------|----|----|-------|
| Leather Cap | +1 | +0 | `^` |
| Iron Helm | +2 | -1 | `^` |

**Boots**:

| Item | AC | EV | Glyph |
|------|----|----|-------|
| Leather Boots | +0 | +1 | `"` |
| Iron Boots | +1 | +0 | `"` |

### Monster Rebalancing

| Monster | HP | AC | EV | Damage | Accuracy |
|---------|----|----|-----|--------|----------|
| Orc | 12 | 1 | 10 | 1d6+1 | +1 |
| Troll | 20 | 2 | 9 | 2d4+3 | +0 |

### UX

- Pickup: `g` key, item goes to inventory (9 slots max)
- Equip: press item's inventory number (1-9), auto-equips if equippable
- Swap: equipping to an occupied slot returns old gear to inventory
- HUD: shows equipped gear `[W:Short Sword] [A:Chain Mail] [H:Cap] [B:Boots]`
- Combat messages show dice: "You attack Orc (14 vs EV 10 — hit!) for 4 damage"

## Implementation Plan

### Phase 1: Data Model

- [x] Add to `types.ts`: `EquipmentSlot`, `Attributes`, `Equippable`, `WeaponStats`, `ArmorStats`
- [x] Update `Fighter` interface: add `attributes`, `maxMp`, `mp`, `ac`, `ev`
- [x] Add `equippable?: Equippable` to `Entity`
- [x] Add dice utility: `rollDice(count, sides)`, `attributeModifier(stat)`

### Phase 2: Equipment Logic

- [x] Add `equipment: Record<EquipmentSlot, Entity | null>` to `GameEngine`
- [x] Modify `useItem()`: equip path (swap logic)
- [x] Add `getEffectiveStats()` helper: computes total AC, EV, attack bonus, damage bonus from equipment + attributes

### Phase 3: Combat Overhaul

- [x] Rewrite `meleeAttack()` for dice-based hit/damage resolution
- [x] Add descriptive combat messages with dice values
- [x] Rebalance player and monster starting stats

### Phase 4: Item Data

- [x] Create all 12 equipment item factories in `data.ts`
- [x] Add equipment to room spawning (alongside potions)

### Phase 5: Display

- [x] Expand HUD: equipment slots + MP bar
- [x] Add tile sprites for new item glyphs (`/`, `)`, `[`, `^`, `"`)

### Phase 6: Verification

- [x] TypeScript compiles clean
- [x] Browser test: pickup, equip, swap, combat with dice, HUD display
- [x] Both ASCII and tile modes render new items
- [x] Peer review

## Out of Scope

- No ring/amulet slots
- No full-screen inventory overlay
- No monster loot drops
- No level-scaled item generation
- No item durability or enchantments
- No magic spells (MP reserved for future)
