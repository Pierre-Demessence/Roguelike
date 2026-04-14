# Combat Formulas

Detailed formulas for hit resolution, damage pipeline, critical hits,
weapon properties, and tuning constants.

## Contents

- [Hit Resolution](#hit-resolution)
- [Constants](#constants)
- [Damage Pipeline](#damage-pipeline)
  - [Raw Damage](#raw-damage)
  - [Critical Hits](#critical-hits)
  - [Block](#block)
  - [Armor](#armor)
  - [Resistance](#resistance)
  - [Weapon Properties](#weapon-properties)

---

## Hit Resolution

```
Hit Chance % = clamp(50 + (Accuracy - Evasion) × 2.5, 5, 100)
```

- **Accuracy** = `DEX_mod + weapon.accuracyBonus + situational modifiers`
- **Evasion** = `AGI_mod + equipment.evBonus + situational modifiers`
- At equal Accuracy/Evasion: 50/50 hit chance
- Every +1 Accuracy over Evasion: +2.5% hit chance
- +20 excess Accuracy = 100% guaranteed hit
- -18 excess Accuracy = 5% minimum hit chance (floor)
- Hit floor: 5% (always hittable)
- No hit ceiling: 100% hit rate is achievable

### Example

A fighter with 14 DEX (+4 accuracy) attacks a goblin with 12 AGI
(+2 evasion), no equipment bonuses:

```
hitChance = clamp(50 + (4 - 2) × 2.5, 5, 100) = 55%
```

---

## Constants

Starting values, to be tuned during content phase.

```typescript
HP_GROWTH            = 3     // base HP per level (class modifies later)
MP_GROWTH            = 2     // base MP per level
MIN_STAT             = 1     // absolute stat floor (after all modifiers)
MIN_MAX_HP           = 1     // max HP can never go below 1
CRIT_PER_DEX         = 0.5   // +0.5% crit chance per DEX modifier point
CRIT_PER_LCK         = 0.25  // +0.25% crit chance per LCK modifier point
BASE_FOV_RADIUS      = 10    // tiles
FOV_PER_PER          = 1     // +1 FOV radius per PER modifier point
HIT_CHANCE_PER_POINT = 2.5   // +2.5% hit chance per accuracy-evasion delta
MIN_HIT_CHANCE       = 5     // % minimum hit chance
HP_REGEN_PER_CON     = 0.15  // +0.15 HP regen/turn per CON modifier point
MP_REGEN_PER_INT     = 0.15  // +0.15 MP regen/turn per INT modifier point
```

---

## Regeneration

Passive HP and MP recovery each turn, computed from race base rates
and attribute modifiers.

```
hpRegenPerTurn = max(0, race.baseHpRegen + CON_mod × HP_REGEN_PER_CON)
mpRegenPerTurn = max(0, race.baseMpRegen + INT_mod × MP_REGEN_PER_INT)
```

- Each entity accumulates fractional regen per turn (`hpRegenAccum`,
  `mpRegenAccum`). When the accumulator reaches ≥ 1, one point is
  healed and the accumulator decrements by 1.
- HP and MP are capped at their respective maximums.
- Dead entities (hp ≤ 0) do not regenerate.
- Race base rates vary significantly — Trolls regenerate fast,
  Constructs have extreme HP regen (training dummies). See [Race & Class](../race-class.md).

---

## Damage Pipeline

An attack that hits goes through these layers in order:

```
Raw Damage → Crit → Block → Armor → Resist
```

Any layer that reduces damage to 0 or below fully negates the attack
(0 damage). There is no global minimum damage floor — block, armor,
and resistance can each independently stop an attack.

### Raw Damage

```
damage = rollDice(weapon.dice, weapon.sides) + damage modifier
```

- Melee: `+ STR_mod`
- Ranged: `+ DEX_mod`
- Spell: `+ INT_mod` (future)

### Critical Hits

Crit chance and crit multiplier vary by **weapon base type**. DEX
contributes to crit chance, LCK provides a small nudge.

```
critChance = weapon.baseCritChance + DEX_mod × CRIT_PER_DEX + LCK_mod × CRIT_PER_LCK
if rand(100) < critChance: damage × weapon.critMultiplier
```

#### Per-weapon-type variation (examples)

| Weapon Type | Base Crit % | Crit Multiplier | Notes |
|-------------|-------------|-----------------|-------|
| Dagger | Higher (~8%) | Lower (×1.5) | Frequent small crits |
| Sword | Medium (~5%) | Medium (×2.0) | Balanced |
| Axe | Lower (~3%) | Higher (×2.5) | Rare devastating crits |
| Mace | Lower (~3%) | Medium (×2.0) | Future: daze on crit? |

*Numbers are illustrative — final tuning during content phase.*

#### Example

A dagger (8% base, ×1.5 multiplier) wielded by a rogue with 14 DEX
(+4 mod) and 10 LCK (+0 mod):

```
critChance = 8 + 4 × 0.5 + 0 × 0.25 = 10%
On crit: a 5-damage roll becomes 5 × 1.5 = 7 (before armor)
```

### Block

Each attack against a shielded defender checks a block attempt if
the defender hasn't exhausted their blocks this turn. Blocks
remaining reset at the start of each turn.

```
if blocks_remaining > 0:
  if rand(100) < shield.blockChance + shield_skill:
    damage -= shield.blockValue
    blocks_remaining -= 1
    if damage ≤ 0: attack fully blocked, stop
```

If the weapon has `blockBypass > 0`, the block check is skipped
on a successful bypass roll: `rand(100) < weapon.blockBypass`.

Shield type determines max blocks per turn:

| Shield Type | Max Blocks/Turn | Character |
|-------------|-----------------|----------|
| Buckler | 1 | Nimble, light, high block chance |
| Kite Shield | 2 | Balanced |
| Tower Shield | 3 | Fortress, heavy, lower block chance |

Block chance and block value come from the shield itself
(+ future shield skill).

### Armor

Flat damage reduction from equipment.

```
effectiveArmor = max(0, armor × (1 - weapon.armorPenPercent / 100) - weapon.armorPenFlat)
damage -= effectiveArmor
if damage ≤ 0: attack absorbed, stop
```

#### Example

A warrior with 12 total armor is hit for 15 damage by a war pick
(armorPenFlat: 3, armorPenPercent: 0):

```
effectiveArmor = max(0, 12 × 1.0 - 3) = 9
damage = 15 - 9 = 6
```

### Resistance

Future system for elemental/magic damage. WIL governs magic
resistance.

```
damage × (1 - resistance%)
if damage ≤ 0: attack resisted, stop
```

### Weapon Properties

Weapons can bypass armor and block.

| Property | Type | Effect | Example |
|----------|------|--------|---------|
| `armorPenFlat` | number | Flat armor ignored | War pick: 3, mace: 2 |
| `armorPenPercent` | number | % armor ignored | Magic weapon: 50% |
| `blockBypass` | number | % chance to skip block check | Dagger: 30%, whip: 50% |

Armor penetration applies percent first, then flat:

```
effectiveArmor = max(0, armor × (1 - armorPenPercent / 100) - armorPenFlat)
```

Most weapons start with 0/0/0 — these are identity traits for specific
weapon types, not universal mechanics.
