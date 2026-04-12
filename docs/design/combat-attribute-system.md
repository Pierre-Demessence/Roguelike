---
created: 2025-04-11
last-updated: 2025-04-12
status: confirmed
purpose: Core combat and attribute design decisions for the roguelike
related:
  - docs/research/combat-system-comparison.md
  - docs/IDEA-BOX.md
  - docs/plans/expanded-attributes.md
---

# Combat & Attribute System Design

This document captures all design decisions (and open questions) for the
core attribute model, combat formulas, and damage pipeline. It is the
source of truth for implementation.

Reference games studied: DCSS, Path of Achra, Elin, Caves of Qud,
ToME4, ADOM. Full comparison at `docs/research/combat-system-comparison.md`.

---

## Shared Interface Contract

Canonical TypeScript interfaces for combat-related data. All plans
(expanded-attributes, equipment, race-class, material) MUST use
these shapes. This prevents each plan from independently inventing
incompatible structures.

```typescript
// --- Weapon ---
interface WeaponStats {
  accuracyBonus: number;
  damageDice: number;
  damageSides: number;
  damageBonus: number;         // flat bonus (from material, enchants, etc.)
  baseCritChance: number;
  critMultiplier: number;
  armorPenFlat: number;        // default 0
  armorPenPercent: number;     // default 0
  blockBypass: number;         // default 0 (percentage)
  twoHanded: boolean;          // default false
}

// --- Armor ---
interface ArmorStats {
  acBonus: number;
  evBonus: number;             // can be negative (heavy armor penalty)
}

// --- Shield (distinct from armor) ---
interface ShieldStats {
  blockChance: number;         // percentage per attack
  blockValue: number;          // flat damage absorbed
  maxBlocksPerTurn: number;    // buckler:1, kite:2, tower:3
  acBonus: number;             // minor passive AC (optional, 0 default)
  evBonus: number;             // EV penalty for heavy shields
}

// --- Equipment Requirements ---
interface EquipRequirements {
  str?: number;
  dex?: number;
  int?: number;
  agi?: number;
}

// --- Equippable (on item entities) ---
interface Equippable {
  slot: EquipmentSlot;
  weaponStats?: WeaponStats;
  armorStats?: ArmorStats;
  shieldStats?: ShieldStats;
  requirements?: EquipRequirements;
  material?: string;           // material ID (from material system)
  baseType?: string;           // base type ID (from material system)
}

// --- computeCombatStats() output ---
interface CombatStats {
  // All 8 modifiers (stat - 10, with effective stat clamped to min 1)
  strMod: number;
  dexMod: number;
  intMod: number;
  conMod: number;
  agiMod: number;
  wilMod: number;
  perMod: number;
  lckMod: number;

  // Derived
  maxHp: number;               // max(1, base + level × (growth + max(0, CON_mod)))
  maxMp: number;               // max(1, base + level × (growth + max(0, INT_mod)))
  accuracy: number;            // DEX_mod + weapon.accuracyBonus
  defense: number;             // AGI_mod + Σ(equipment.evBonus)
  totalArmor: number;          // Σ(equipment.acBonus) — no stat contribution
  critChance: number;          // weapon.baseCrit + DEX_mod × K + LCK_mod × J
  fovRadius: number;           // BASE_FOV + PER_mod (+ race.fovBonus when available)

  // Weapon (from mainHand or unarmed defaults)
  weapon: WeaponStats;

  // Shield (from offHand, or null)
  shield: ShieldStats | null;
}
```

**Rules:**

- Stat clamping (`max(1, effectiveStat)`) happens ONCE inside
  `computeCombatStats()`, after summing base + race + equipment + buffs.
- `baseEv` and `baseAc` do NOT exist on Fighter — all defense comes
  from attributes and equipment.
- `level` is a field on Fighter (default 1, stub until leveling system).
- `blocksRemaining` is a transient field on Fighter, reset each turn.

## Known Design Risks (Monitor During Testing)

**DEX multi-role:** DEX currently feeds accuracy, crit chance, AND
ranged damage — 3 combat jobs vs. 1 for other stats. This may make
DEX dominant. If testing confirms, move crit chance to LCK as the
primary crit stat (ToME4 uses Cunning, not DEX, for crits).

**Flat DR at high armor:** With 5+ armor slots and material progression,
total AC can grow large enough that most attacks deal minimum 1 damage.
If testing shows armor trivialization, add a hardiness cap
(`effectiveArmor = min(armor, rawDamage × 0.5)`) per ToME4.

---

## Attributes

Eight ability scores. Every entity (player and enemies) can have all
eight. Modifier formula applies identically to all.

| Attr | Category | Primary Role | Feeds Into |
|------|----------|-------------|------------|
| **STR** | Offensive | Raw physical force | Melee damage bonus, carry weight, heavy weapon/armor requirements |
| **DEX** | Offensive | Precision, hand-eye coordination | Accuracy (to-hit), ranged damage bonus, crit chance, parry |
| **INT** | Offensive | Magical knowledge | Spell power, max MP, item identification (future) |
| **CON** | Defensive | Physical toughness | Max HP, poison/disease resist, HP regen rate |
| **AGI** | Defensive | Bodily quickness | Evasion (dodge defense), AP pool (speed system, future), movement speed |
| **WIL** | Defensive | Mental fortitude | Magic resist, mental status resist (confusion, charm, fear) |
| **PER** | Utility | Awareness, senses | FOV radius, trap detection, see hidden/stealthy enemies |
| **LCK** | Hidden | Fortune (can go negative) | Crit chance nudge, loot quality modifier, random event outcomes |

### Attribute philosophy

- **STR vs DEX:** STR = force (damage), DEX = precision (accuracy). A
  strong but clumsy fighter hits hard but misses often. A precise but
  weak fighter hits consistently but for less damage.
- **DEX vs AGI:** DEX = hand-eye (aim, parry, crit). AGI = full-body
  (dodge, speed, initiative). A sharpshooter (high DEX, low AGI) can
  aim perfectly but can't dodge. An acrobat (low DEX, high AGI) avoids
  everything but can't aim.
- **CON vs STR for HP:** Universal among reference games. Separating
  HP from damage creates meaningful build choices. A glass cannon
  (high STR, low CON) exists.
- **WIL vs CON:** Physical vs mental resistance. Without WIL, fighters
  would also be magic-resistant, eliminating mage identity.
- **PER:** Passive/exploration stat. Creates a real dilemma: dump PER
  and walk into traps, miss hidden enemies, have narrower FOV.
- **LCK:** Small nudges, not a primary stat. Can go negative (curses).
  Visible through emergent effects ("Lucky find!" messages).

### Stat scale and modifier formula

**Confirmed: `modifier(stat) = stat - 10`. No halving.**

- Baseline of 10 = normal human (+0 modifier)
- Every point above 10 is a +1 bonus, every point below is a -1 penalty
- No "dead" points like D&D's even/odd system
- Stat 14 = +4, stat 6 = -4

### Stat floor

**Confirmed: effective stat minimum = 1.**

After all modifiers (race, equipment, buffs, debuffs, curses), the
final effective stat is clamped to `max(1, effectiveStat)`. A stat of
1 gives modifier = -9, which is brutal but valid. The engine applies
the floor — debuffs stack freely without special-casing.

### One stat, one combat job

Each attribute has a single primary combat role. This prevents any
single stat from being too dominant:

| Stat | Combat Job |
|------|------------|
| STR | Melee damage |
| DEX | Accuracy, crit chance |
| CON | Max HP |
| AGI | Evasion (dodge defense) |
| INT | Spell power, max MP (future) |
| WIL | Magic resist (future) |
| PER | FOV radius |
| LCK | Hidden nudges (crit, loot) |

---

## Hit Resolution

**Model: ToME4-style percentage (confirmed)**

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

### Hit floor: 5% (confirmed)

Even the most evasive target can be hit 5% of the time. Complete
invincibility would eliminate tension.

### No hit ceiling (confirmed)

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

**Model: layered damage reduction (confirmed, Path of Achra inspired)**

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

### Block mechanics (confirmed: hybrid)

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

### Armor (confirmed: equipment-only flat DR)

Armor comes entirely from equipment. No attribute feeds into it.
CON governs HP pool, not damage reduction. This keeps gear
important — you can't just stack CON and ignore armor.

Future: race traits like "thick skin" may grant innate armor
as a racial passive, but that's race-specific, not stat-derived.

### Armor break (confirmed: no, not initially)

No global armor break mechanic. The "minimum 1 damage on hit"
rule prevents complete negation. If armor feels too absolute in
testing, add armor break as a weapon property or enchantment
effect — a meaningful equipment choice, not random noise.

### Crit timing (confirmed: before armor)

Critical hit multiplier is applied BEFORE armor reduction.
Pipeline: Raw → Crit → Block → Armor → Resist → Min 1.

Crits should feel dangerous. A dagger crit for ×1.5 still has to
get through armor, but the multiplied damage has teeth.

---

## Critical Hits

**Model: damage multiplier with weapon-variable parameters (confirmed)**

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

## HP / MP Derivation

**Confirmed: race-provided base + per-level scaling.**

```
maxHP = max(1, race_base_hp + level × (HP_GROWTH + max(0, CON_mod)))
maxMP = max(1, race_base_mp + level × (MP_GROWTH + max(0, INT_mod)))
```

- **Race base:** each race provides a base HP and MP pool. Until the
  race system is built, use placeholder constants (BASE_HP = 20,
  BASE_MP = 10).
- **Per-level growth:** `HP_GROWTH + max(0, CON_mod)` HP per level. At CON 10
  (mod 0), +3 HP/level. At CON 14 (mod +4), +7 HP/level.
- **CON_mod floored at 0:** negative CON modifiers do not reduce HP
  growth — the minimum per-level gain equals the race's base
  HP_GROWTH. This preserves race identity (a tough race always
  outscales a fragile one). CON investment purely boosts HP.
  Final maxHP also floored to 1 as a safety net.
- **MP identical pattern:** INT_mod instead of CON_mod.

---

## Weapon Properties

**Confirmed: weapons can bypass armor and block.**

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

## Decision Log

All open questions resolved 2025-04-12. Rationale preserved below.

### 1. Modifier formula → `stat - 10` (confirmed)

Every point counts. No D&D-style halving. A stat of 10 = +0 (neutral
human baseline), 14 = +4, 6 = -4. Simpler to reason about and every
race/class modifier point is meaningful.

### 2. Hit floor → 5%, no hit ceiling (confirmed)

- **Floor 5%:** Even the most evasive target can be hit. Prevents
  invincibility.
- **No ceiling:** 100% hit rate is achievable. Missing a rat as a
  level 50 warrior is frustrating, not dramatic. Asymmetric by design:
  defense has a floor (always hittable), offense has no cap (skill
  guarantees hits).

### 3. Armor break → No (confirmed)

Minimum 1 damage prevents total negation. Armor break may appear
later as a weapon property or enchantment, not a global mechanic.

### 4. Crit timing → Before armor (confirmed)

Raw → Crit → Block → Armor → Resist → Min 1. Crits punish
armored targets. Armor still helps but crits have teeth.

### 5. Block model → Hybrid (confirmed)

Block chance checked per attack, limited by shield type (buckler:1,
kite:2, tower:3 blocks/turn). Creates tactical positioning depth.

### 6. Block stat → Shields are self-sufficient (confirmed)

Block chance and block value come from **the shield itself** plus
future shield skill. NO attribute feeds into blocking. Each stat
has ONE combat job — tying STR/DEX to shields would make them too
dominant. Shield proficiency comes from skill investment, not from
having high STR or DEX.

### 7. Armor → Equipment only (confirmed)

CON governs HP/resilience, not damage reduction. Armor comes from
gear. Race traits ("thick skin") may grant innate armor as a racial
passive, but that's race-specific, not stat-derived.

### 8. FOV → base 10 + PER_mod (confirmed)

`FOV_RADIUS = 10 + PER_mod`. At PER 10 (neutral), FOV = 10 tiles.
1 PER = 1 tile of vision range. Clean, tangible.

### 9. Constants (starting values, to be tuned)

```typescript
// HP / MP
BASE_HP              = 20    // placeholder until race system
BASE_MP              = 10    // placeholder until race system
HP_GROWTH            = 3     // base HP per level (class modifies later)
MP_GROWTH            = 2     // base MP per level

// Stat bounds
MIN_STAT             = 1     // absolute stat floor (after all modifiers)
MIN_MAX_HP           = 1     // max HP can never go below 1

// Combat
CRIT_PER_DEX         = 0.5   // +0.5% crit chance per DEX modifier point
CRIT_PER_LCK         = 0.25  // +0.25% crit chance per LCK modifier point
BASE_FOV_RADIUS      = 10    // tiles (down from current 80)
FOV_PER_PER          = 1     // +1 FOV radius per PER modifier point
HIT_CHANCE_PER_POINT = 2.5   // +2.5% hit chance per accuracy-defense delta
MIN_HIT_CHANCE       = 5     // % minimum hit chance
```

---

## Combat Flow Summary

```
1. ATTACKER declares attack on DEFENDER

2. HIT CHECK
   accuracy = DEX_mod + weapon.accuracyBonus
   defense  = AGI_mod + equipment.evBonus
   hitChance = clamp(50 + (accuracy - defense) × 2.5, 5, 100)
   → Roll: if rand(100) >= hitChance → MISS, stop

3. RAW DAMAGE
   damage = rollDice(weapon.dice, weapon.sides) + STR_mod (melee)

4. CRITICAL CHECK
   critChance = weapon.baseCrit + DEX_mod × 0.5 + LCK_mod × 0.25
   → if rand(100) < critChance: damage × weapon.critMultiplier

5. BLOCK (if defender has shield and blocks remaining this turn)
   if weapon.blockBypass > 0: roll rand(100) < blockBypass → skip block
   blockChance = shield.blockChance + shield_skill (future)
   → if rand(100) < blockChance:
       damage -= shield.blockValue
       blocks_remaining -= 1
       if damage ≤ 0 → BLOCKED, stop

6. ARMOR
   effectiveArmor = max(0, armor × (1 - weapon.armorPenPercent/100) - weapon.armorPenFlat)
   damage -= effectiveArmor
   if damage ≤ 0 → ABSORBED, stop

7. RESISTANCE (future, elemental/magic)
   damage × (1 - resistance%)

8. APPLY
   damage = max(1, damage)
   defender.hp -= damage
   if hp ≤ 0 → DEATH
```
