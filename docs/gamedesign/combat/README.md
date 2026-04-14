---
created: 2025-04-11
last-updated: 2025-04-12
status: confirmed
purpose: Core combat and attribute design decisions for the roguelike
related:
  - docs/design/research/combat-system-comparison.md
  - docs/roadmap/IDEA-BOX.md
---

# Combat & Attribute System Design

Master design doc for the core attribute model, combat formulas, and damage
pipeline. Source of truth for implementation.

Reference games studied: DCSS, Path of Achra, Elin, Caves of Qud,
ToME4, ADOM. Full comparison at [combat system comparison](../research/combat-system-comparison.md).

Combat-related TypeScript interfaces (WeaponStats, ArmorStats, ShieldStats, CombatStats, etc.)
are documented in [Architecture — Combat Interfaces](../../technical/architecture.md#combat-interfaces).

## Contents

- [Attributes](attributes.md) — 8 stats, modifier formula, HP/MP derivation
- [Combat Formulas](combat-formulas.md) — hit resolution, damage pipeline, crits, weapons, derived stats
- [Decision Log](decisions.md) — resolved design questions with rationale

---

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

## Combat Flow Summary

```
1. ATTACKER declares attack on DEFENDER

2. HIT CHECK
   accuracy = DEX_mod + weapon.accuracyBonus
   evasion  = AGI_mod + equipment.evBonus
   hitChance = clamp(50 + (accuracy - evasion) × 2.5, 5, 100)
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
   if damage ≤ 0 → RESISTED, stop

8. APPLY
   defender.hp -= damage
   if hp ≤ 0 → DEATH
```
