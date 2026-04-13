# Combat Formulas

Detailed formulas for hit resolution, damage pipeline, critical hits,
weapon properties, and derived stats.

---

## Hit Resolution

**Model: ToME4-style percentage**

```
Hit Chance % = clamp(50 + (Accuracy - Defense) × 2.5, 5, 100)
```

- **Accuracy** = `DEX_mod + weapon.accuracyBonus + situational modifiers`
- **Defense** = `AGI_mod + equipment.evBonus + situational modifiers`
- At equal Accuracy/Defense: 50/50 hit chance
- Every +1 Accuracy over Defense: +2.5% hit chance
- +20 excess Accuracy = 100% guaranteed hit
- -18 excess Accuracy = 5% minimum hit chance (floor)

**Why this model:**

- Transparent — player can see exact hit chance
- No wasted investment — every point matters up to the cap
- No dice roll variance in the resolution itself (the randomness IS
  the percentage; no "roll d20 and compare")
- Scales cleanly into endgame without needing re-tuning

### Hit floor: 5%

Even the most evasive target can be hit 5% of the time. Complete
invincibility would eliminate tension.

### No hit ceiling

There is NO maximum miss chance — 100% hit rate IS achievable.
If you massively outclass a target, you should hit it every time.
Missing a rat when you're a level 50 warrior is frustrating, not
dramatic. The asymmetry is intentional:

- **Defense floor:** you're always hittable (5%) — preserves danger
- **Offense ceiling:** none — skill guarantees hits

### Unseen attacker penalty

Future system (stealth). ToME4 has a flat 2/3 miss chance against
unseen enemies. Worth noting for later.

---

## Damage Pipeline

**Model: layered damage reduction (Path of Achra inspired)**

### Full pipeline

An attack that hits goes through these layers in order:

```
1. RAW DAMAGE
   = rollDice(weapon.dice, weapon.sides) + damage modifier
   Melee: + STR_mod
   Ranged: + DEX_mod
   Spell:  + INT_mod (future)

2. CRITICAL HIT CHECK
   Crit chance = weapon.baseCritChance + DEX_mod × K + LCK_mod × J
   If crit: raw damage × weapon.critMultiplier

3. BLOCK CHECK (shield layer)
   If weapon.blockBypass > 0: roll bypass (rand(100) < blockBypass → skip)
   If defender has shield equipped and blocks_remaining > 0:
     Block chance = shield.blockChance + shield_skill (future)
     If blocked: reduce damage by shield.blockValue
     blocks_remaining -= 1
     If damage ≤ 0: attack fully blocked, stop here

4. ARMOR REDUCTION (flat DR layer)
   effectiveArmor = max(0, armor × (1 - weapon.armorPenPercent/100) - weapon.armorPenFlat)
   damage = damage - effectiveArmor
   If damage ≤ 0: attack shrugged off, stop here

5. RESISTANCE (% reduction layer, future)
   For elemental/magic damage: damage × (1 - resistance%)
   WIL governs magic resistance

6. FINAL
   damage = max(1, damage)
```

### Block mechanics (hybrid)

Each attack against a shielded defender checks a block attempt if
the defender hasn't exhausted their blocks this turn:

```
if blocks_remaining > 0:
  if rand(100) < shield.blockChance + shield_skill:
    damage -= shield.blockValue
    blocks_remaining -= 1
```

Shield type determines max blocks per turn:

| Shield Type | Max Blocks/Turn | Character |
|-------------|-----------------|----------|
| Buckler | 1 | Nimble, light, high block chance |
| Kite Shield | 2 | Balanced |
| Tower Shield | 3 | Fortress, heavy, lower block chance |

**Shields are self-sufficient.** Block chance and block value come
from the shield itself (+ future shield skill), NOT from character
attributes. This keeps each stat focused on one combat job and
prevents STR/DEX from being too dominant.

### Armor (equipment-only flat DR)

Armor comes entirely from equipment. No attribute feeds into it.
CON governs HP pool, not damage reduction. This keeps gear
important — you can't just stack CON and ignore armor.

Future: race traits like "thick skin" may grant innate armor
as a racial passive, but that's race-specific, not stat-derived.

### Armor break (no, not initially)

No global armor break mechanic. The "minimum 1 damage on hit"
rule prevents complete negation. If armor feels too absolute in
testing, add armor break as a weapon property or enchantment
effect — a meaningful equipment choice, not random noise.

### Crit timing (before armor)

Critical hit multiplier is applied BEFORE armor reduction.
Pipeline: Raw → Crit → Block → Armor → Resist → Min 1.

Crits should feel dangerous. A dagger crit for ×1.5 still has to
get through armor, but the multiplied damage has teeth.

---

## Critical Hits

**Model: damage multiplier with weapon-variable parameters**

- Crit chance and crit multiplier vary by **weapon base type**
- DEX contributes to crit chance
- LCK provides a small nudge
- No weapon-specific crit effects for now (CoQ-style effects like
  "axes cleave armor" are a future enhancement possibility)

### Per-weapon-type variation (examples)

| Weapon Type | Base Crit % | Crit Multiplier | Notes |
|-------------|-------------|-----------------|-------|
| Dagger | Higher (~8%) | Lower (~×1.5) | Frequent small crits |
| Sword | Medium (~5%) | Medium (~×2.0) | Balanced |
| Axe | Lower (~3%) | Higher (~×2.5) | Rare devastating crits |
| Mace | Lower (~3%) | Medium (~×2.0) | Future: daze on crit? |

*Numbers are illustrative — final tuning during content phase.*

### Crit formula

```
Crit chance % = weapon.baseCritChance + DEX_mod × CRIT_PER_DEX + LCK_mod × CRIT_PER_LCK
If rand(100) < crit chance: damage × weapon.critMultiplier
```

---

## Weapon Properties

**Weapons can bypass armor and block.**

| Property | Type | Effect | Example |
|----------|------|--------|---------|
| `armorPenFlat` | number | Flat armor ignored | War pick: 3, mace: 2 |
| `armorPenPercent` | number | % armor ignored | Magic weapon: 50% |
| `blockBypass` | number | % chance to skip block check | Dagger: 30%, whip: 50% |

### Application order (armor penetration)

Percent first, then flat:

```
effectiveArmor = max(0, armor × (1 - armorPenPercent / 100) - armorPenFlat)
```

A weapon with 50% pen + 2 flat vs 20 armor: `max(0, 20 × 0.5 - 2) = 8`.

Most weapons start with 0/0/0 — these are identity traits for specific
weapon types, not universal mechanics.

---

## Derived Stats Summary

| Derived Stat | Formula | Primary Attribute |
|-------------|---------|-------------------|
| Max HP | `max(1, race_base + level × (HP_GROWTH + max(0, CON_mod)))` | CON |
| Max MP | `max(1, race_base + level × (MP_GROWTH + max(0, INT_mod)))` | INT |
| Accuracy | `DEX_mod + weapon.accuracyBonus` | DEX |
| Defense (Evasion) | `AGI_mod + equipment.evBonus` | AGI |
| Melee Damage Bonus | `STR_mod` | STR |
| Ranged Damage Bonus | `DEX_mod` | DEX |
| Crit Chance | `weapon.baseCrit + DEX_mod × K + LCK_mod × J` | DEX, LCK |
| Block Chance | `shield.blockChance + shield_skill` | Equipment, Skill |
| Armor Value | `equipment.totalArmor` | Equipment |
| Magic Resist | WIL-based (future) | WIL |
| FOV Radius | `10 + PER_mod` | PER |

---

## Constants (starting values, to be tuned)

```typescript
HP_GROWTH            = 3     // base HP per level (class modifies later)
MP_GROWTH            = 2     // base MP per level
MIN_STAT             = 1     // absolute stat floor (after all modifiers)
MIN_MAX_HP           = 1     // max HP can never go below 1
CRIT_PER_DEX         = 0.5   // +0.5% crit chance per DEX modifier point
CRIT_PER_LCK         = 0.25  // +0.25% crit chance per LCK modifier point
BASE_FOV_RADIUS      = 10    // tiles (down from current 80)
FOV_PER_PER          = 1     // +1 FOV radius per PER modifier point
HIT_CHANCE_PER_POINT = 2.5   // +2.5% hit chance per accuracy-defense delta
MIN_HIT_CHANCE       = 5     // % minimum hit chance
```
