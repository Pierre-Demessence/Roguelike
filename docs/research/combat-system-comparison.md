---
created: 2025-04-11
purpose: Design reference for attribute and combat system decisions
sources: DCSS, Path of Achra, Elin, Caves of Qud, ToME4, ADOM
---

# Combat System Research — Reference Games Comparison

## Attribute Systems

| Game | # Stats | Stats | Scale | Modifier Formula |
|------|---------|-------|-------|------------------|
| **DCSS** | 3 | STR, INT, DEX | 0–125 (start ~8 each) | No explicit modifier; each stat feeds directly into formulas |
| **Path of Achra** | 3 | STR, DEX, WIL | Unbounded (small ints) | Direct scaling: each point = fixed bonus (+25 Life/STR, +2 Speed/DEX, etc.) |
| **Elin** | 8+1 | STR, END, DEX, PER, LER, WIL, MAG, CHA + Luck | Unbounded (grow continuously) | `curve()` compression after thresholds; stats/N fed into formulas |
| **Caves of Qud** | 6 | STR, AGI, TOU, WIL, INT, EGO | Start ~16, grow slowly | `(stat - 16) / 2` (D&D-like, centered at 16) |
| **ToME4** | 6+1 | STR, DEX, CON, MAG, WIL, CUN + Luck (hidden) | 10–60 (soft cap) | Per-point bonuses (e.g., +1.0 Phys Power/STR, +4.0 Max Life/CON) with tiered rescaling |
| **ADOM** | 9 | STR, DEX, TOU, LER, WIL, CHA, APP, MANA, PER | 1–99 | Threshold-based (e.g., +1 dmg per 2 STR above 12) |

### Key Observations

- **3-stat systems** (DCSS, Path of Achra) are simpler but each stat must do
  more work. DCSS STR = damage + encumbrance + heavy armor effectiveness.
- **6-stat systems** (CoQ, ToME4) hit a sweet spot: enough axes for
  distinct builds without overwhelming. Both separate CON/TOU from STR.
- **8+ stat systems** (Elin, ADOM) offer maximum build diversity but
  require complex tuning and can feel opaque.
- **Every game with >3 stats separates HP from STR** — HP is always
  tied to a dedicated toughness/constitution stat.
- **Luck as hidden stat:** ToME4 and Elin both have Luck but handle it
  differently. ToME4 makes it a small passive nudge above baseline 50.
  Elin uses it as reroll probability.

---

## Hit Resolution

| Game | Model | Formula |
|------|-------|---------|
| **DCSS** | Attacker rolls vs. defender rolls (opposed) | `1d(toHit)` vs `avg(2d(2×EV - 1))`. 5% auto-miss floor. |
| **Path of Achra** | Opposed roll (accuracy vs dodge) | `rand(1, Accuracy)` vs `rand(1, Dodge)`. 10% guaranteed hit. |
| **Elin** | Multi-layered roll sequence | ToHit roll vs Evasion roll. Multiple crit/miss checks in sequence. |
| **Caves of Qud** | d20 + mods vs static DV (threshold) | `1d20 + AGI_mod + weapon_acc > target DV`. Nat 20 = auto-hit (melee). |
| **ToME4** | Percentage from stat difference | `50% + (Accuracy - Defense) × 2.5%`. Capped at 0–100%. |
| **ADOM** | Roll vs layered DV (threshold) | Roll vs Base DV → Dodge DV → Shield DV (3 layers). ~8% floor. |

### Key Observations

- **Opposed rolls** (DCSS, Path of Achra, Elin) create more variance and
  drama — both sides feel like they have agency.
- **Threshold systems** (CoQ, ADOM) are simpler and more predictable.
- **ToME4's percentage model** is elegant: +20 accuracy above defense =
  guaranteed hit. Clear ceiling, no wasted investment.
- **Most games have a hit floor** (5–10%) — can't become unhittable.
- **ADOM's 3-layer DV** is unique: base → dodge → shield, each trains
  independently. Interesting but complex.

---

## Damage & Damage Reduction

| Game | Damage Model | DR Type | DR Source |
|------|-------------|---------|-----------|
| **DCSS** | Weapon dice + mods | Random 0 to AC | AC from armor. GDR formula provides minimum reduction. |
| **Path of Achra** | Base × WIL scaling + increases - resist | Block (flat) → Armor (flat) → Resistance (%) | Block from DEX+shield, Armor from STR+gear. Both 100% vs physical, reduced vs elemental. 10% armor break chance. |
| **Elin** | Complex dice × multipliers | PV (flat) + % DR | PV from gear, % DR from skills/enchants. Fatal PV caps spike damage. |
| **Caves of Qud** | Penetration system: d10-2 triplet vs AV | Penetration rolls vs AV | Each successful pen = full weapon damage again. High AV = exponential damage reduction. |
| **ToME4** | stat × power × mastery | Armor (flat, capped by Hardiness %) → Resist (%) → DR (flat) | 3 layers. Armor early = multiplicative benefit (before crits/multipliers). |
| **ADOM** | Weapon dice + STR bonus | PV (flat, after crit multiplier) | PV from Toughness + gear. Crit × damage THEN subtract PV. |

### Key Observations

- **Flat DR dominates** — most games use "subtract armor from damage."
- **Caves of Qud's penetration system** is the most unique: roll triplets
  to see how many times damage multiplies. High AV makes weak attacks
  bounce off entirely but strong attacks still hurt.
- **DCSS random 0-to-AC** is interesting: AC 10 could block 0 or 10,
  adding variance to defense itself.
- **ToME4's Hardiness %** caps armor effectiveness per hit: armor can
  only absorb X% of the incoming damage. Prevents heavy armor from
  trivializing all hits.
- **Path of Achra's 10% armor break** keeps armor from being absolute —
  sometimes a hit just goes through.
- **Multiple layers** (block → armor → resist → DR) is common in the
  more complex games. Creates distinct upgrade paths.

---

## Critical Hits

| Game | Crit Exists? | Trigger | Effect |
|------|-------------|---------|--------|
| **DCSS** | **No** | N/A | No crits. Weapon brands add conditional effects instead. |
| **Path of Achra** | Minimal | 20% chance (Assassin ability) | +20% base damage. Not a core system. |
| **Elin** | Yes | PER-based + skill-based + situational | Max dice roll (all dice show maximum). Multi-check system. |
| **Caves of Qud** | Yes | Nat 20 (5%, expandable) | +1 PV, +1 extra pen, auto-hit (melee). Weapon-specific effects (axe cleaves AV, cudgel dazes). |
| **ToME4** | Yes | Cunning × 0.3% + Luck × 0.3 + gear | ×1.5 damage (multiplier, after armor). Shrug-off chance from DEX. |
| **ADOM** | Yes | ~5–15% (Luck-dependent) | ×2 damage before PV. Missile crits ×2–5. |

### Key Observations

- **DCSS doesn't have crits at all** — and it works fine. Weapon brands
  (flaming, freezing, etc.) fill the "exciting hit" niche.
- **CoQ weapon-specific crit effects** are the most interesting:
  axes cleave armor, cudgels daze, short blades bleed. Crits become
  weapon identity rather than just More Damage.
- **Crit before vs after armor** matters hugely:
  - ADOM: crit multiplier BEFORE PV → crits devastate armored targets
  - ToME4: crit multiplier AFTER armor → crits more consistent but
    less swingy
- **DEX-based crit resistance** (ToME4's "shrug off") is a nice counter.

---

## Shield / Blocking

| Game | Model | Details |
|------|-------|---------|
| **DCSS** | Separate SH stat, limited blocks/turn | Buckler: 2/turn, Kite: 3, Tower: 4. SH checked after EV miss. DEX + Shields skill scale it. |
| **Path of Achra** | Block chance % + block value | 15% per equipped item in hand + DEX. Block reduces damage by value. 100% effective vs physical. |
| **Elin** | Shield skill + passive DR | Shield Bash at skill 5+. Passive damage reduction. Taunt redirects hits. |
| **Caves of Qud** | Shield adds to AV on block | Shield AV only when block succeeds. Not separate from armor system. |
| **ToME4** | Shield as stat source + talents | Shield provides armor, defense. Talent tree for active abilities. |
| **ADOM** | 3rd DV layer | Shield DV checked last. Separate skill trains only on blocks. |

### Key Observations

- **DCSS's limited blocks/turn** is the most interesting: Tower Shield
  = 4 blocks/turn means it matters HOW MANY enemies attack you, not
  just how hard. Tactical positioning matters.
- **ADOM's skill-trains-on-block** creates organic progression —
  you get better at blocking by actually blocking.
- **Shields as separate defense layer** (DCSS, ADOM) vs **shields as
  stat boost** (ToME4, CoQ). The former is more tactical.

---

## HP / Resource Derivation

| Game | HP Source | Scale | MP/Mana |
|------|----------|-------|---------|
| **DCSS** | Not explicitly STR; species-dependent | Moderate | INT-driven |
| **Path of Achra** | STR × 25/point + Vigor | Large numbers (1000s+) | No mana pool; WIL for healing/cooldowns |
| **Elin** | STR + END + WIL (multi-attribute) | Moderate-large | MAG + WIL + LER + PER |
| **Caves of Qud** | TOU score (level 1 = TOU, then +1d4+TOU_mod/level) | Moderate | No traditional mana; mutation cooldowns |
| **ToME4** | CON × 4.0 + Life Rating × level scaling | Large (1000s at endgame) | WIL × 5.0 (mana), WIL × 2.5 (stamina) |
| **ADOM** | TOU (primary) + STR + WIL (minor) | Moderate | MANA attribute |

### Key Observations

- **Every game with >3 stats gives HP its own attribute** (CON, TOU, END).
- **Multi-attribute HP** (Elin: STR+END+WIL) creates more build paths
  but is harder to balance.
- **ToME4's Life Rating** is per-class: Berserker has higher rating than
  Mage. Race + class = your HP growth rate. Clean design.
- **Path of Achra** uses very large HP numbers — each STR point = +25 HP.
  Makes each point feel impactful.

---

## Unique Mechanics Worth Noting

### DCSS — Three-Layer Defense

AC (reduce damage) / EV (dodge) / SH (block). Three completely independent
defense systems that create build archetypes: dodge-tank, armor-tank,
shield-specialist.

### Path of Achra — Inflexibility

Heavy gear increases "Inflexibility" stat which DIVIDES speed and
willpower damage bonus. Creates a real tradeoff: heavy armor = tanky but
slow and magically weak. Elegant single-number penalty.

### Elin — Curve Compression

`curve(input, start, step, rate)` compresses high values with diminishing
returns after thresholds. Prevents stat stacking from being linear forever.

### Caves of Qud — Penetration Triplets

Rolling 3×d10 vs armor to determine how many times you multiply weapon
damage. High armor makes weak attacks bounce off but can't tank forever.
Creates emergent "minimum weapon quality per enemy tier."

### ToME4 — Tiered Rescaling

All combat stats go through diminishing return tiers (first 20 points
cost 1 raw each, next 20 cost 2 raw each, etc.). Prevents infinite
stat stacking without hard caps.

### ADOM — Layered DV Training

Each DV layer (base/dodge/shield) trains independently when that specific
layer is what saved you. Shield skill ONLY improves when shield blocks.
Organic, emergent progression.

### Elin — Fatal PV

When damage ≥ 10% max HP: `damage = 10% + (excess × 100/(200 + FatalPV × 10))`.
Prevents one-shots, scales with a dedicated stat. Anti-frustration design.

### ToME4 — Armor Before Multipliers

Armor reduction applied BEFORE talent multipliers and crits. This means
even small armor values are multiplicatively amplified by other bonuses.
Deeply counterintuitive but creates interesting math.
