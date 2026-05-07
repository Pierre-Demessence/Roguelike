# Ranged Combat — Design Research

> Game design + technical research for adding ranged weapons (bows, crossbows, slingshots, blowguns…).
> Throwing already exists. Magic is out of scope (separate system). All ranged should reuse the existing targeting UI.

---

## TL;DR (recommended direction)

1. **Reuse the targeting controller.** `enterTargetingMode` (`src/ui/targeting.ts`) already handles range, LoS, trajectory preview, AoE, hover tooltips, and confirm/cancel. Building a parallel system would be wasted work and split the UX.
2. **Use a `Tag.WeaponRanged` tag plus `range` on `WeaponStats`.** The tag drives behavior (DEX vs. STR, ammo, LoS, targeting UI), `range` is just "how far this weapon hits". A spear with `range: 2` and no `WeaponRanged` tag stays melee — no DEX scaling, no ammo, no targeting UI.
3. **No new `Ranged` equipment slot.** Bows/crossbows go in `MainHand` and are `twoHanded: true`. Hand crossbow / slingshot go in `MainHand` *or* `OffHand` (one-handed ranged dual-wield allowed).
4. **Ammo: V2.** V1 ships infinite ammo. Adds Quiver slot + ammo stacks once the core loop works.
5. **Combat resolution: reuse `resolveAttack`.** Same hit/crit/armor/shield pipeline as melee.
6. **Action: `rangedAttack { weaponSlot, targetX, targetY }`.** Mirrors `throwItem`. Strict trajectory: first entity along the line takes the hit.
7. **Click an enemy = auto-fire** if a ranged weapon is equipped and target is in range + LoS. `f` key opens the targeting cursor for tile-aimed shots / keyboard-only play.

This makes ranged combat ~80% reuse and keeps the weapon/equipment model coherent.

---

## Current State (what exists)

### Targeting (already generic)

- `src/types/targeting.ts` — `TargetingConfig { mode, origin, minRange, maxRange, requiresLOS, aoeShape, showRangeOverlay, showTrajectory, onConfirm, onCancel, validate, tooltipInfo }`.
- `src/ui/targeting.ts` — `enterTargetingMode`, `validateTarget` (bounds → Chebyshev range → LoS via `hasLineOfSight` from `@pierre/ecs/modules/grid-based` → custom validator), `confirmTarget`, `updateTargetingHover` (Bresenham trajectory + AoE preview).
- `src/main.tsx` — mouse hover/click and keyboard (Esc/right-click cancel) wiring is global; any new mode plugs in for free.
- `mode: 'throw'` is just a string label; nothing in the controller is throw-specific. **Adding `mode: 'ranged'` is purely cosmetic** (used for cursor color / tooltip styling).

### Throwing (the closest analog)

- `src/ui/throw-targeting.ts` — `enterThrowTargeting(itemIndex, item, submitAction, map, playerPos)` builds the config and submits `{ type: 'throwItem', itemIndex, targetX, targetY }`.
- `src/mechanics/throw.ts` — `computeThrowRange(strMod)`, `computeThrowAccuracy(dexMod, distance)`, `resolveThrowLanding(...)` (STR shortfall + DEX deflection on miss).
- Hit pipeline on impact: dodge check → `resolveAttack` → potion-on-target side effects.

### Weapons / equipment

- `src/components/equipment.ts` — `WeaponStats { accuracyBonus, armorPenFlat, armorPenPercent, baseCritChance, blockBypass, critMultiplier, damageBonus, damageDice, damageSides, twoHanded }`. **No `range` field — melee=1 is implicit.**
- Slots: `Amulet, Body, Cloak, Feet, Hands, Head, MainHand, OffHand, Ring1, Ring2`. **No `Ranged` / `Quiver` / `Ammo` slot.**
- `getEquippableSlots` / `canEquipToSlot` already handle `twoHanded` (MainHand only) and one-handed (MainHand or OffHand).

### Combat

- `src/mechanics/combat.ts` — `computeCombatStats` resolves equipped weapons and falls back to `UNARMED_WEAPON 1d4`. `resolveAttack(attackerStats, defenderStats, blocksRemaining)` is fully symmetric — reusable for any single-target attack.
- `meleeAttack(world, events, attackerId, defenderId, ...)` is the high-level wrapper. A `rangedAttack` wrapper would call `resolveAttack` the same way.

### Existing mentions

- `docs/roadmap/IDEA-BOX.md` — "Ranged combat (Mid)", "Goblin archer", "Projectiles as physical entities" idea.
- No `src/` code references bows / projectiles / ammo / quiver. Clean slate.

---

## Design Questions & Recommendations

### Q1: Reuse targeting UI, or build a new one?

**Reuse.** The targeting controller is already generic — `mode` is a label, validators are pluggable, AoE shapes already exist (single, line, cone, radius). Adding a `'ranged'` mode is one string. Building a separate system would mean duplicating Bresenham trajectory rendering, range overlay, LoS gating, hover tooltips, and input wiring. No upside.

The only place a "different" UI helps is if ranged needs something targeting doesn't have yet — e.g. piercing line, multi-shot. Those should be added to the targeting system as new `aoeShape` variants and reused for spells/breath weapons later. Don't fork.

### Q2: New `Ranged` equipment slot, or reuse `MainHand`?

**Reuse `MainHand`.** A bow occupies your hands. `twoHanded: true` already prevents off-hand use for longbows/crossbows. One-handed ranged (slingshot, hand crossbow) sits in MainHand without `twoHanded` and can dual-wield with a melee off-hand or shield — which is interesting design space, not a bug.

A separate Ranged slot would mean:

- A character with a sword *and* a bow is always strictly better than one with just a sword. Bad: removes the melee-vs-ranged trade-off that makes ranged a meaningful choice.
- More inventory/UI complexity for little payoff.

The "swap to melee when adjacent" cost is part of what makes archery feel different. Keep it.

**Defer:** quick-swap mechanic (e.g. press a key to swap MainHand with a stowed weapon) — nice-to-have once it actually feels needed.

### Q3: Ammo system — V1 or V2?

**V2.** V1 ships with infinite ammo baked into the weapon. Reasons:

- The interesting decisions in ranged combat are *targeting, positioning, range, LoS*. Ammo management is a separate axis.
- Ammo introduces: a new equipment slot (Quiver), stackable item entities, ammo type compatibility (arrows≠bolts≠stones), recovery/breakage on miss, vendor/loot integration. That's a feature in itself.
- Shipping rangedness first lets us validate the targeting+combat loop before deciding whether ammo adds fun or just friction.

When V2 lands:

- Add `EquipmentSlot.Quiver`.
- Add an `Ammo` item category with a `ammoType: 'arrow' | 'bolt' | 'stone' | 'dart'` tag.
- `WeaponStats` (or a new `RangedWeaponStats`) declares accepted `ammoType[]`.
- Action executor decrements the quiver stack on shoot. No ammo equipped → can't fire (or fall back to `unarmedRanged` rocks at low damage? probably just block the action and message).
- Recovery: % chance the projectile is recoverable from the landing tile. Ties into the "projectiles as physical entities" idea from IDEA-BOX. Defer that physicalization to V3.

### Q4: How does ranged weapon damage scale?

**DEX-driven** (V1 decision).

- **Accuracy:** `BASE + DEX_MOD * k - distance * falloff` (same shape as `computeThrowAccuracy`). Per-weapon `accuracyFalloffPerTile` lets crossbows (mechanical, flat) have low falloff and bows/slingshots have higher falloff.
- **Damage:** `weapon.damageDice` + `weapon.damageBonus` + DEX modifier. Symmetric with melee using STR.
- **Crit:** reuse existing `baseCritChance` / `critMultiplier`. High-crit "sniper" weapons fall out naturally.

(Future: a `damageStat: 'str' | 'dex'` flag on `WeaponStats` would let bows return to STR scaling — draw weight — and finesse melee weapons like rapiers use DEX. Not needed for V1 but keep the door open by not hard-coding DEX in `combat.ts` more than necessary; consider a small helper `weaponAttackStat(weapon)` that returns `'str'` for melee, `'dex'` for ranged.)

### Q5: Misses — deflection, evasion, or both?

Throwing uses cardinal deflection on miss (item lands on a neighbor of the target). Ranged should use **standard combat evasion** via `resolveAttack`, not deflection.

Reasons:

- Throwing deflects because the *item* matters (it lands somewhere, you may want to retrieve it, potions break on impact). For arrows in V1 with no recovery, we don't care where the arrow ends up.
- `resolveAttack` already handles miss (evasion roll) cleanly. Reusing it keeps melee and ranged symmetric.
- When ammo recovery lands in V2, *then* compute a landing tile (reuse `resolveThrowLanding` shape, or simpler: arrow stops at first blocker along the trajectory).

The `accuracyBonus` field on `WeaponStats` plus the distance falloff feeds into the attacker's accuracy stat for the `resolveAttack` hit roll. No new code path needed.

### Q6: LoS rules

- **Require LoS to fire** (`requiresLOS: true` in targeting config). Standard roguelike convention; matches throwing.
- **Friendly fire / line blocking:** if the trajectory passes through another entity, does the shot hit them instead? Two designs:
  - **Strict:** any entity on the trajectory blocks the shot (hits the first one). Realistic, makes positioning matter.
  - **Loose:** trajectory ignores intermediate entities; only the target is hit. Simpler, less punishing.
  - **Recommendation:** **strict, with target highlighted.** Show the trajectory in the UI; if an enemy stands in the way, highlight *them* as the actual target. Gives the player agency. Matches what throwing already does (Bresenham line is rendered live).
- **Cover / partial cover:** out of scope for V1. Could be added later as a per-tile defense bonus when fired through.

### Q7: Enemy ranged AI

- AI gets `allowedActions` capability sets eventually (`docs/gamedesign/research/ai-behaviors.md`). A `rangedAttack` capability lets goblin archers fire from distance.
- V1: a single new AI behavior `kiter` — shoots if target is in range and LoS, otherwise moves away to maintain distance. Uses the same `rangedAttack` action.
- This is the second big payoff of reusing the action system: enemy ranged "just works" once the action exists.

### Q8: Trajectory entity (V3 idea)

IDEA-BOX mentions "projectiles as physical entities". Tempting but not needed for V1/V2:

- V1/V2 resolve hits instantly (turn-based, no animation timing required for correctness).
- V3 (or rendering polish): spawn a short-lived projectile entity for visual flavor and to enable mid-flight effects (wind, deflection auras, catching arrows). Pure rendering/effects layer on top of the resolved outcome.

---

## Proposed Data Model Changes

**Critical: separate "is this ranged?" from "how far does it hit?".** A spear with reach 2 is *not* a ranged weapon — it's a melee weapon that hits one tile further. A bow with range 6 is ranged. Both have `range > 1`, but they behave completely differently (ammo, stat scaling, LoS rules, targeting UI). Don't conflate them.

**Use a tag for the categorical question, a number for the numeric one.** The codebase already classifies weapons via the existing `Tag` enum (`WeaponBlade`, `WeaponPolearm`, `WeaponOneHanded`…). `category` is already overloaded across `ItemInfo.category` (`'consumable' | 'equipment' | …`) and `BaseType.category` (`'weapon' | 'shield' | 'armor'`); reusing that name on `WeaponStats` would be a footgun.

```ts
// src/types/item-tags.ts
export const Tag = {
  // existing …
  WeaponRanged: 'weapon-ranged',
} as const;

// src/components/equipment.ts
export interface WeaponStats {
  // existing fields …
  range?: number;                  // default 1. Max attack distance regardless of melee/ranged.
                                   //   Spear (no WeaponRanged tag, range 2). Crossbow (WeaponRanged, range 6).
  accuracyFalloffPerTile?: number; // default 0. Mostly for ranged; melee reach weapons use 0.
}
```

Behavior dispatch:

- Tags **do not include** `WeaponRanged` → melee path. Existing `meleeAttack`. Adjacent or within `range` (Chebyshev). No LoS check, no targeting UI for `range === 1`. For `range > 1` (spears, later), still no targeting UI — click an enemy in reach, attacker resolves attack from current tile (or steps + attacks; design call later). Stat: STR.
- Tags **include** `WeaponRanged` → new `rangedAttack` path. Targeting UI for tile-aimed shots, auto-fire on click-to-enemy. LoS required. Strict trajectory blocking. Stat: DEX (V1).

That's it for V1. No new slot, no new component, no new field beyond `range`/`accuracyFalloffPerTile` and one tag.

V2 (ammo) adds:

```ts
EquipmentSlot.Quiver
Equippable.ammoStats?: { ammoType: 'arrow' | 'bolt' | 'stone' | 'dart'; quantity: number; }
WeaponStats.acceptedAmmo?: AmmoType[]
```

---

## V1 Scope Checklist (suggested implementation plan)

- [ ] Add optional `range`, `accuracyFalloffPerTile` to `WeaponStats` (defaults preserve melee behavior: `1`, `0`).
- [ ] Add `Tag.WeaponRanged` in `src/types/item-tags.ts`.
- [ ] Add `rangedAttack` action type in `src/types/actions.ts`.
- [ ] Add `enterRangedTargeting` in `src/ui/ranged-targeting.ts` (mirrors `throw-targeting.ts`; reads weapon from MainHand-or-OffHand-with-ranged, `mode: 'ranged'`).
- [ ] Add executor in `src/systems/action-executor.ts`: validate range/LoS, **walk the trajectory and pick the first entity hit (strict friendly fire)**, call `resolveAttack` with DEX-derived accuracy, emit events, end turn.
- [ ] Generalize click-on-enemy in `src/game/game.ts`: if a ranged weapon is equipped and the enemy is in range + LoS, submit `rangedAttack` instead of pathing toward them.
- [ ] Hook `f` keybind to `enterRangedTargeting` (uses whichever hand has the ranged weapon; MainHand wins on ties).
- [ ] Add the V1 weapon: small crossbow in `src/content/builders.ts` (`category: 'ranged'`, one-handed, `range: 6` or so, modest damage dice).
- [ ] Tests: range gating, distance accuracy falloff, hit pipeline parity with melee, blocked-by-LoS rejection, **trajectory hits first entity along the line**, click-to-fire vs. click-to-move dispatch.
- [ ] Update `docs/technical/features.md` and `docs/gamedesign/` references.

V2 (later): ammo, quiver, recovery.

V3 (later): projectile entities, friendly-fire/cover rules, special shots (multi-shot, piercing, bouncing).

---

## Open Questions for Pierre — Resolved

1. **Stat:** DEX-only for V1.
2. **Friendly fire:** strict — trajectory hits the first entity along the line.
3. **Ammo:** V2 (V1 ships infinite).
4. **One-handed ranged dual-wield:** allowed. V1 weapon: small (hand) crossbow.
5. **Fire keybind:** yes (`f` reserved).

## Click vs. F-key — Interaction Model

The right way to think about this: **click is "do the obvious thing"; F is "fire deliberately"**.

### Click-on-enemy

Same logic as melee, generalized to weapon range:

- **Has a ranged weapon equipped** *and* enemy is within range *and* LoS clear → **fire automatically** (no targeting UI, no extra confirmation, just like clicking an adjacent enemy with a sword).
- **Has a ranged weapon equipped** but enemy is out of range or LoS blocked → **move toward** (existing pathing).
- **Only melee equipped** → move toward (existing).
- **Adjacent + has melee** → melee attack (existing).

This makes ranged feel like an extension of melee, not a separate mode. Click an enemy across the room with a bow equipped → arrow flies. Same gesture, longer reach.

### F key

For tiles, not entities. The cases click can't handle:

- Aiming at a tile (e.g. shoot a explosive barrel, target empty space for an AoE V2).
- Keyboard-only play (no mouse).
- "I want to manually pick the trajectory through that crowd" — opens targeting UI even when click would work.

So `f` always opens the targeting cursor; click-on-enemy is the shortcut for the common case. Same relationship as throwing's keyboard `t` vs. the inventory throw button.

### Which hand fires?

- **MainHand is ranged → fire MainHand** (V1).
- **OffHand is ranged, MainHand is melee/empty/shield → fire OffHand.**
- **Both hands ranged → fire MainHand** (V1). Dual-fire is a future feature, not a V1 default — adding two-shot logic + dual-wield accuracy penalty + animation timing in V1 would balloon scope.
- **Neither hand ranged → fire is unavailable.** Pressing `f` shows "You have no ranged weapon equipped." Click-on-out-of-range-enemy still pathfinds toward them (existing behavior — nothing changes for melee-only loadouts).

### Melee + 1H ranged when adjacent to an enemy

- **Click the adjacent enemy → melee attack with whichever hand has melee.** Standard expectation. Pulling out the crossbow at point-blank when you have a sword in your other hand is wrong.
- **Press F → ranged attack with the off-hand crossbow** (even though there's a melee enemy adjacent — you're explicitly choosing to fire). Possibly with a "point-blank" accuracy penalty as a future tuning lever; ignore in V1.
- This makes the melee-MainHand + crossbow-OffHand build genuinely interesting: stab-or-shoot is your call each turn.

### Two ranged 1H weapons

V1: only MainHand fires (see above). The OffHand ranged weapon contributes nothing mechanically until V2 dual-fire / ammo. Yes that's slightly silly — but coding "shoot both" needs a damage/accuracy model that doesn't exist yet (mirror the dual-wield melee `DUAL_WIELD_*` constants? per-shot turn cost? animation pacing?). Defer.

## Reach (melee range > 1) — preview, not part of V1

The tag-vs-range split is the answer to "what about spears". V1 does not implement reach weapons, but the data model supports them cleanly:

- Spear: no `WeaponRanged` tag, `range: 2`, `twoHanded: false`. Click an enemy 2 tiles away → attack from current tile (or step + attack — call later).
- Halberd: no `WeaponRanged` tag, `range: 2`, `twoHanded: true`.
- Whip: no `WeaponRanged` tag, `range: 2`, plus a future "disarm on hit" effect.

Reach melee uses the same `meleeAttack` path with the existing STR-based pipeline; only the "is the enemy adjacent" check generalizes to "is the enemy within `weapon.range`". No targeting UI, no LoS check, no ammo. Fully separate from ranged.
