# Gold & Currency System — Brainstorm Report

> **Date**: 2025-04-15
> **Status**: Brainstorm / Pre-design
> **Context**: The game currently has no currency system. Items are entity-based (ECS), inventory is an unbounded `EntityId[]`, and no weight/stacking/capacity mechanic exists. The roadmap mentions "Money & shops" and "Merchant NPC" as mid-priority ideas.

---

## Table of Contents

1. [Approach A — Scalar Value on Fighter / Dedicated Component](#approach-a--scalar-value)
2. [Approach B — Gold as a Regular Item Entity](#approach-b--gold-as-a-regular-item-entity)
3. [Approach C — Gold as a Stackable Item (New Stacking System)](#approach-c--gold-as-a-stackable-item)
4. [Approach D — Wallet / Currency Pouch Component](#approach-d--wallet--currency-pouch-component)
5. [Approach E — Multiple Denominations (Copper/Silver/Gold)](#approach-e--multiple-denominations)
6. [Approach F — Gold Has Weight](#approach-f--gold-has-weight)
7. [Approach G — Gold as Material (Material System Integration)](#approach-g--gold-as-material)
8. [Comparison Matrix](#comparison-matrix)
9. [Recommendation](#recommendation)

---

## Approach A — Scalar Value

**Description**: Add a `gold: number` field to an existing component (e.g., `Fighter`) or create a tiny dedicated `Currency` component `{ gold: number }`.

### How it works
- Gold is **never an entity**. It's just a number on the creature.
- Picking up gold from the floor: floor gold is a simple entity with a `GoldDrop` component `{ amount: number }`. On pickup, the amount is added to the player's counter and the floor entity is destroyed.
- Merchants read/write the player's `gold` field directly.
- Enemies can also have gold (drop on death).

### Pros
| # | Pro |
|---|-----|
| 1 | **Simplest implementation** — one number, no new systems. |
| 2 | **Zero ECS overhead** — gold doesn't consume entity IDs in inventory. |
| 3 | **Trivial serialization** — just a number in save data. |
| 4 | **Fast merchant UI** — no need to count/aggregate items. |
| 5 | **No stacking system required.** |
| 6 | **Natural for display** — HUD shows "Gold: 342" trivially. |

### Cons
| # | Con |
|---|-----|
| 1 | **Gold isn't a "real" item** — can't drop it on the floor piece by piece, can't trade partial amounts to NPCs in item-based interactions. |
| 2 | **No weight** — gold is weightless by definition in this model. If you later want encumbrance, gold gets a free pass (unrealistic). |
| 3 | **Divergent pickup logic** — picking up gold is different from picking up items (add-to-counter vs. add-to-inventory). |
| 4 | **Can't interact with gold as an object** — no "throw gold", no "leave gold on altar", no gold piles as decoration. |
| 5 | **Two "loot" systems** — enemies drop items (entities) AND gold (number). |

### Roguelike precedent
- **Angband**, **DCSS (pre-removal)**, **Sil**: Gold is a simple counter.
- **DCSS (modern)**: Removed gold entirely — items are the economy.

---

## Approach B — Gold as a Regular Item Entity

**Description**: Gold is an item entity like any other. Each gold pile on the ground is an entity with an `ItemComponent` variant. Each gold piece in inventory is a separate entity.

### How it works
- Define a "Gold" item template: `{ effect: { type: 'gold', amount: 50 } }` or a new `GoldComponent { amount: number }`.
- Picking up gold = picking up any item (goes into `inventory.items[]`).
- Gold piles on the floor are entities with Position + Renderable + GoldComponent.
- Spending gold: find gold entities in inventory, reduce/destroy them.

### Pros
| # | Pro |
|---|-----|
| 1 | **Unified item pipeline** — gold uses the same pickup, drop, render, save/load as all items. |
| 2 | **Gold is tangible** — can be dropped, thrown, placed on altars, used in traps. |
| 3 | **Enemies can carry gold** — naturally, as inventory items. |
| 4 | **Floor gold** is just another item on the map tile. |

### Cons
| # | Con |
|---|-----|
| 1 | **Entity bloat** — if 50 gold = 50 entities, the ECS drowns. Even if each pile is one entity with `amount`, inventory fills with gold entities. |
| 2 | **Awkward accounting** — "How much gold do I have?" requires iterating all inventory entities, filtering for gold, summing amounts. |
| 3 | **UI complexity** — inventory panel must aggregate or hide gold entries. |
| 4 | **No stacking** — current inventory is `EntityId[]` with no stack concept. Gold piles of different amounts are separate entries. |
| 5 | **Splitting/merging** — need logic to split a pile when paying, merge piles on pickup. Error-prone. |

### Roguelike precedent
- **Nethack**: Gold is an item (gold pieces), stackable.
- **Brogue**: Gold is an item on the floor, absorbed into a counter on pickup (hybrid).

---

## Approach C — Gold as a Stackable Item (New Stacking System)

**Description**: Introduce a general-purpose stacking system for items. Gold is the first (and maybe primary) user of it. Stackable items share one entity ID but have a `quantity` field.

### How it works
- Add a `Stackable` component: `{ quantity: number, maxStack?: number }`.
- Gold template: `{ stackable: { quantity: 1, maxStack: Infinity }, ... }`.
- Pickup logic: if the item is stackable and an existing stack of the same type is in inventory, merge (increase quantity). Otherwise, add as new entry.
- Potions could also become stackable later (common roguelike pattern).
- Spending: decrement quantity; if 0, destroy entity.

### Pros
| # | Pro |
|---|-----|
| 1 | **General-purpose** — stacking benefits potions, arrows, scrolls, reagents, not just gold. |
| 2 | **Unified item pipeline** — gold is just another stackable item. |
| 3 | **Efficient** — one entity per stack, not per unit. |
| 4 | **Natural UI** — "Gold × 342" alongside "Health Potion × 5". |
| 5 | **Floor piles** are single entities with quantity. |
| 6 | **Splitting** is a first-class operation ("drop 50 gold on the floor"). |

### Cons
| # | Con |
|---|-----|
| 1 | **Significant new system** — stacking touches inventory, pickup, drop, serialization, UI, item comparison, and potentially crafting. |
| 2 | **Template matching** — need a way to identify "same item type" for merge decisions. By template ID? By component equality? |
| 3 | **Partial operations** — paying 30 gold from a stack of 100 requires "split" logic (create new entity with remainder, or just decrement in-place). |
| 4 | **Complexity for something that may only be needed for gold** right now. |

### Roguelike precedent
- **Nethack**: Full stacking system for all items (gold, arrows, potions, gems).
- **Cogmind**: Stacking for parts/ammo.

---

## Approach D — Wallet / Currency Pouch Component

**Description**: A dedicated `Wallet` or `CurrencyPouch` component on creatures that holds currencies as key–value pairs. Separate from inventory entirely.

### How it works
- New component: `Wallet { currencies: Record<CurrencyType, number> }`.
- `CurrencyType = 'gold' | 'gems' | 'souls' | ...` (extensible).
- Floor gold is still an entity (GoldDrop), but on pickup it goes into the wallet, not inventory.
- Merchants interact with the wallet.
- Can support multiple currency types from day one.

### Pros
| # | Pro |
|---|-----|
| 1 | **Clean separation** — currency isn't mixed with gear/consumables in inventory. |
| 2 | **Multi-currency ready** — souls for enchanting, gems for special merchants, etc. |
| 3 | **Simple accounting** — `wallet.currencies.gold` is O(1). |
| 4 | **UI clarity** — wallet display separate from inventory list. |
| 5 | **No stacking system needed** for this purpose alone. |

### Cons
| # | Con |
|---|-----|
| 1 | **Two loot channels** — items go to inventory, currency goes to wallet. Pickup logic forks. |
| 2 | **Gold isn't an item** — same limitations as Approach A (can't drop/throw/interact with gold as an object) unless you add conversion logic. |
| 3 | **Over-engineered** if only one currency type is ever used. |
| 4 | **Enemies need wallet too** — adds component to every gold-carrying creature. |

### Roguelike precedent
- **Tales of Maj'Eyal (ToME)**: Separate gold counter, supports multiple resource types.
- **Diablo series**: Gold counter separate from inventory (though Diablo I had gold as inventory item).

---

## Approach E — Multiple Denominations (Copper/Silver/Gold)

**Description**: Instead of one "gold" number, use a denomination system (e.g., 100 copper = 1 silver, 100 silver = 1 gold). Can be combined with any of the above storage approaches.

### How it works
- Prices are expressed in copper (base unit).
- Display logic converts to mixed notation: "2g 45s 10c".
- Floor drops can be copper piles, silver piles, or gold piles with different glyphs/colors.

### Pros
| # | Pro |
|---|-----|
| 1 | **Flavor & immersion** — finding a gold coin vs. a copper coin feels different. |
| 2 | **Natural progression** — early floors drop copper, deep floors drop gold. |
| 3 | **Visual variety** on the dungeon floor. |
| 4 | **Price granularity** — can have cheap (5c) and expensive (50g) items. |

### Cons
| # | Con |
|---|-----|
| 1 | **UI complexity** — conversion display, change calculation. |
| 2 | **Mental overhead** for the player — "Do I have enough?" requires arithmetic. |
| 3 | **No gameplay benefit** — identical to a single number internally. The "variety" is cosmetic. |
| 4 | **Change-making** — paying 1g for a 50s item; do you get change? In what denomination? |
| 5 | **Most modern roguelikes dropped this** — DCSS, Brogue, Cogmind all use either no currency or a single type. |

### Roguelike precedent
- **Nethack**: Had "gold pieces" (one denomination, simple).
- **D&D-based CRPGs**: Copper/Silver/Gold/Platinum, but these are menu-driven, not real-time.
- **Dwarf Fortress**: Multiple metals as currency, but DF is DF.

---

## Approach F — Gold Has Weight

**Description**: Orthogonal to the storage approach — if gold has physical weight that contributes to an encumbrance system.

### How it works
- Requires a weight/encumbrance system (doesn't exist yet).
- Each gold piece (or gold unit) has a weight value.
- Total carried weight affects movement speed, combat, or stamina.

### Pros
| # | Pro |
|---|-----|
| 1 | **Realism & decision-making** — "Do I carry 2000 gold or drop some to move faster?" |
| 2 | **Prevents hoarding** — natural gold sink through weight limits. |
| 3 | **Synergy with encumbrance** — if you build weight for items, gold fits naturally. |
| 4 | **Flavor** — gold is heavy metal; it *should* have weight. |

### Cons
| # | Con |
|---|-----|
| 1 | **Requires weight system** — a major feature that doesn't exist. Gold alone doesn't justify it. |
| 2 | **Tedium** — managing gold weight on top of equipment weight is fiddly. Most players find this annoying in practice. |
| 3 | **Punishes exploration** — finding gold becomes a burden. Feels bad. |
| 4 | **Complexity for merchants** — "I found a shop but I'm overweight, can't buy that armor because I can't carry the gold I already have." |
| 5 | **Most roguelikes avoid this** — even Nethack (which has weight) makes gold weightless. |

### Roguelike precedent
- **Nethack**: Gold has zero weight despite full encumbrance system.
- **ADOM**: Gold has weight — it's famously tedious.
- **Caves of Qud**: Weight on currency (Drams of water) — but it's a *survival* mechanic, not just bookkeeping.

---

## Approach G — Gold as Material (Material System Integration)

**Description**: Add "Gold" as a new material in the existing material system. Gold items are crafted/found. Gold ore or gold bars are items that can be melted/spent.

### How it works
- Gold joins iron, steel, etc. as a material.
- "Gold Ring", "Gold Amulet" are equipment pieces.
- Separate "Gold Coins" item for currency.
- Potentially: gold items can be "smelted" or "sold" for their material value.

### Pros
| # | Pro |
|---|-----|
| 1 | **Flavor** — "Gold Amulet" sounds great. More variety in accessories. |
| 2 | **Material system reuse** — no new system needed for gold-as-material. |
| 3 | **Item value derived from material** — iron sword < steel sword < gold sword in sell price. |

### Cons
| # | Con |
|---|-----|
| 1 | **Doesn't solve currency** — "Gold" material and "gold coins for buying" are separate concerns. |
| 2 | **Gold weapons/armor are traditionally weak** — gold is soft. Misleading if gold material = best stats. |
| 3 | **Tangential to the actual question** — this is flavor, not economy. |

### Roguelike precedent
- **Nethack**: Gold is both a material (for some items) and a currency (gold pieces). Orthogonal systems.

---

## Comparison Matrix

| Criterion | A: Scalar | B: Item Entity | C: Stackable | D: Wallet | E: Denominations | F: Weight | G: Material |
|-----------|:---------:|:--------------:|:------------:|:---------:|:-----------------:|:---------:|:-----------:|
| Implementation effort | ★☆☆ | ★★☆ | ★★★ | ★★☆ | ★★☆ (addon) | ★★★ (addon) | ★☆☆ (addon) |
| ECS consistency | Low | High | High | Medium | N/A | N/A | N/A |
| Gold as droppable object | No | Yes | Yes | No¹ | N/A | N/A | N/A |
| UI simplicity | ★★★ | ★☆☆ | ★★☆ | ★★★ | ★☆☆ | ★☆☆ | N/A |
| Future extensibility | Low | Medium | ★★★ | ★★★ | Medium | Medium | Low |
| Merchant readiness | ★★★ | ★☆☆ | ★★☆ | ★★★ | ★★☆ | N/A | N/A |
| Player cognitive load | ★★★ | ★★☆ | ★★★ | ★★★ | ★☆☆ | ★☆☆ | N/A |
| Precedent alignment | Strong | Mixed | Strong | Moderate | Weak | Weak | N/A |

¹ Unless hybrid approach is used (wallet on pickup, entity on floor).

> **Note**: E, F, G are orthogonal modifiers — they can be combined with any of A–D.

---

## Recommendation

### Primary: **Approach A (Scalar) + Hybrid Floor Entities**

**Rationale**:

1. **Matches the game's current complexity level.** The inventory has no stacking, no weight, no capacity. Introducing a full stacking system just for gold is over-engineering at this stage.

2. **Fastest path to merchants.** A `gold` number on `Fighter` (or a tiny `Currency` component) lets you build merchant UI immediately without touching the item pipeline.

3. **Floor gold is still tangible.** Gold drops on the floor ARE entities (Position + Renderable + `GoldDrop { amount }`) — they render as `$` glyphs in different colors by amount tier. On pickup, the floor entity is destroyed and the amount is added to the player's counter. This gives visual variety and spatial meaning without the cost of true item-gold.

4. **Upgrade path is clear.** If you later add stacking (Approach C) for potions/arrows, you can migrate gold into that system. The scalar approach doesn't paint you into a corner — it's the simplest thing that works now, and *every* migration path from it is straightforward.

5. **Roguelike consensus.** The vast majority of traditional roguelikes (Angband, DCSS, Sil, Brogue) treat gold as a number, not an item. The only exception is Nethack, which has a full stacking system to support it.

### What to skip (for now)

| Skip | Why |
|------|-----|
| **Multiple denominations (E)** | Adds cognitive load with zero gameplay benefit. Use a single "gold" unit. |
| **Gold weight (F)** | No encumbrance system exists. Building one for gold alone is unjustified. If encumbrance comes later, gold weight can be added then. |
| **Gold as material (G)** | Orthogonal concern. Can be added independently later for flavor items. |
| **Wallet component (D)** | Over-engineered for one currency type. If multi-currency becomes real (gems, souls), refactor then. |
| **Full stacking (C)** | Valuable feature, but should be designed for ALL stackable items (potions, scrolls, arrows), not just gold. Plan it as its own feature when the item system needs it. |

### Suggested implementation shape

```
Fighter component (or new Currency component):
  gold: number  (default: 0)

New GoldDrop component (floor-only):
  amount: number

Pickup logic:
  if entity has GoldDrop → add amount to player.gold, destroy entity
  else → normal item pickup

Enemy death:
  if enemy.gold > 0 → spawn GoldDrop entity at death position

Merchant:
  reads/writes player.gold directly

UI:
  HUD shows "Gold: {n}" next to HP/MP
```

This is ~30 lines of game logic, one new component, and a UI label. You can have merchants running the same week.
