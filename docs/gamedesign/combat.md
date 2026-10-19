# Combat and attributes

How attributes turn into combat numbers, and how one attack resolves. Implementation: [combat.ts](../../src/mechanics/combat.ts), [dice.ts](../../src/mechanics/dice.ts), [constants.ts](../../src/config/constants.ts). The reasoning behind the main rules (modifier formula, hit floor, no armor break, `armorPenPercent` as a fraction) is in [decisions](../decisions.md).

## Attributes

Eight ability scores, held by every entity (player and enemies); the same formulas apply to all.

| Attr | Role | Where it matters today |
| --- | --- | --- |
| STR | Force | Melee damage bonus, carry capacity, throw range |
| DEX | Precision | Accuracy, crit chance, throw accuracy, dual-wield penalty reduction; ranged damage |
| CON | Toughness | Max HP growth, HP regeneration |
| AGI | Quickness | Evasion |
| INT | Magical knowledge | Max MP growth, MP regeneration; spell power once spells exist |
| WIL | Mental fortitude | Reserved for magic and mental resistance; no effect yet |
| PER | Awareness | FOV radius |
| LCK | Fortune (can be negative) | Crit chance |

Each attribute has one primary combat job, so no single stat dominates: STR is damage, DEX is precision, AGI is dodging, CON is HP, WIL is resistance. DEX also feeds crit chance and ranged damage, which makes it the stat to watch in playtests; if it dominates, crit chance moves to LCK.

### Modifier and floor

`modifier(stat) = stat - 10`. A stat of 10 is +0, 14 is +4, 6 is -4. The effective stat (base plus equipment enchantment bonuses) is clamped to a minimum of `MIN_STAT` = 1 before the modifier is taken, so debuffs stack freely and the worst modifier is -9.

### HP and MP

```text
maxHP = max(1, race.baseHp + level * (race.hpGrowth + max(0, CON_mod)))
maxMP = max(0, race.baseMp + level * (race.mpGrowth + max(0, INT_mod)))
```

Each race supplies a base pool and a per-level growth ([races](../../src/content/races.ts)). Negative modifiers do not reduce growth, so a tough race always outgrows a fragile one and CON or INT investment only adds. At CON 10 and `hpGrowth` 3, a character gains 3 HP per level; at CON 14, 7. Max HP and MP from equipment attributes are derived through `getEffectiveMaxima` ([effective-attributes.ts](../../src/mechanics/effective-attributes.ts)).

### Regeneration

```text
hpRegenPerTurn = max(0, race.baseHpRegen + CON_mod * 0.015)
mpRegenPerTurn = max(0, race.baseMpRegen + INT_mod * 0.015)
```

(`HP_REGEN_PER_CON`, `MP_REGEN_PER_INT`.) Fractional regeneration accumulates per entity (`hpRegenAccum`, `mpRegenAccum`); each whole point heals one HP or MP, capped at the maximum. Dead entities do not regenerate, and MP regenerates only while alive. Race rates differ: humanoid races use about 0.05 HP and 0.03 MP per turn (Dwarf 0.06, Troll 0.08), and the gearless creature races (Bat, Slime, Construct and the animals) have a base of 100 HP per turn, which refills HP every turn ([regen.ts](../../src/systems/regen.ts), [races.ts](../../src/content/races.ts)). See [Race and class](race-class.md).

### Other derived values

- FOV radius = `BASE_FOV_RADIUS` (10) + PER_mod.
- Carry capacity = 60 + 5 * STR_mod. Carried weight over capacity applies tiers: Burdened (above 1.0x) -1 evasion; Strained (above 1.33x) -3 evasion and -1 accuracy; Overloaded (above 1.66x) -5 evasion, -2 accuracy, no movement or pickup ([weight.ts](../../src/mechanics/weight.ts)).

## Attack resolution

An attack runs these steps in order; any step that reduces damage to zero ends it.

```text
Hit check -> Raw damage -> Crit -> Block -> Armor
```

There is no minimum-damage rule and no armor break: block and armor can each reduce an attack to 0, which is intended (a knight shrugs off rats). If armor stacking trivializes mid-level enemies, the designated fix is a hardiness cap on effective armor relative to raw damage (see [decisions](../decisions.md)).

### Hit check

```text
accuracy  = DEX_mod + weapon.accuracyBonus + encumbrance accuracy penalty
evasion   = AGI_mod + sum(armor evBonus) + encumbrance evasion penalty
hitChance = clamp(50 + (accuracy - evasion) * 2.5, 5, 100)
```

Equal accuracy and evasion hit 50% of the time; each point of difference moves it 2.5 points. +20 guarantees a hit; the floor of 5% means a target is always hittable. Example: DEX 14 (+4) against AGI 12 (+2), no gear: `50 + 2 * 2.5 = 55%`.

### Raw damage and crit

```text
damage = rollDice(weapon.damageDice, weapon.damageSides) + STR_mod + weapon.damageBonus
critChance = weapon.baseCritChance + DEX_mod * 0.5 + LCK_mod * 0.25
on crit: damage = floor(damage * weapon.critMultiplier)
```

Crit chance and multiplier belong to the weapon base type; the default multiplier is 2. Crits apply before block and armor, so they punish armored targets. Example: a dagger (8%, x1.5) wielded at DEX 14 and LCK 10 crits 10% of the time; a 5-damage roll becomes 7 before armor.

Unarmed attacks use 1d4 with no bonuses.

### Block

Each shield has `blockChance` (%), `blockValue` (flat reduction) and `maxBlocksPerTurn`. A defender's block pool is the sum of `maxBlocksPerTurn` over the equipped shields and resets at the start of its turn. Per attack, while the pool is above 0:

1. If the weapon has `blockBypass` > 0, roll it; on success the block step is skipped.
2. Otherwise each equipped shield rolls its `blockChance` in turn; the first success blocks: `damage = max(0, damage - blockValue)` and the pool drops by 1.
3. If damage reaches 0 the attack is blocked and ends.

No attribute feeds blocking: shields supply their own numbers ([decisions](../decisions.md)).

| Shield | Block chance | Block value | Blocks per turn |
| --- | --- | --- | --- |
| Buckler | 40% | 2 | 1 |
| Kite Shield | 30% | 4 | 2 |
| Tower Shield | 20% | 8 | 3 |

### Armor

```text
effectiveArmor = max(0, armor * (1 - armorPenPercent) - armorPenFlat)
damage = max(0, damage - effectiveArmor)
```

`armor` is the sum of `acBonus` over equipped armor. `armorPenPercent` is a fraction in 0..1, not a 0..100 percentage: 0.5 ignores half the armor. Percent penetration applies first, then flat. Example: 12 armor against a Mace (`armorPenFlat` 2) gives `12 * 1 - 2 = 10`, so a 15-damage hit deals 5.

Weapons carry three armor and block bypass properties, all 0 by default and identity traits of specific weapon types:

| Property | Effect | Example |
| --- | --- | --- |
| `armorPenFlat` | Flat armor ignored | Mace 2, Great Mace 3 |
| `armorPenPercent` | Fraction of armor ignored (0..1) | 0.5 ignores half |
| `blockBypass` | % chance to skip the block step | Dagger 30 |

### Resistance

Not built. The damage result reserves a `resist` outcome and WIL is earmarked as the governing attribute.

## Weapons

Weapon stats come from the base type ([base-types.ts](../../src/content/base-types.ts)), then material and enchantments modify them (see [Items](items.md)). Crit profiles differ by type:

| Weapon | Base crit | Multiplier | Notes |
| --- | --- | --- | --- |
| Dagger | 8% | x1.5 | Accuracy +2, 30% block bypass |
| Long Sword | 5% | x2 | |
| War Axe | 3% | x2.5 | |
| Mace | 3% | x2 | 2 flat armor penetration |
| Battleaxe (2H) | 5% | x3 | Accuracy -2 |

### Dual wielding

With a weapon in each hand, the main hand attacks first, then the off hand, each with its own dice, crit and accuracy bonus. Accuracy takes -2 (main hand) and -4 (off hand), each reduced by `floor(DEX_mod / 2)` and never raised above 0.

## Ranged and thrown attacks

- **Firing a ranged weapon** (a weapon tagged `weapon.ranged`, with a `range`): the first fighter along the line takes the shot (strict friendly fire), which is not always the clicked one. The shot uses the melee hit check with the fired weapon's own `accuracyBonus` and crit chance, whichever hand holds it, minus a distance falloff:

  ```text
  hitChance = clamp(50 + (accuracy - evasion) * 2.5 - d * accuracyFalloffPerTile, 5, 100)
  ```

  `d` is the Chebyshev distance to the fighter hit, and falloff is in hit-chance percentage points per tile. A Hand Crossbow (falloff 5) against an equal-evasion target 4 tiles away loses 20 points: 50% becomes 30%. Damage adds DEX_mod instead of STR_mod; block and armor apply as in melee. The targeting tooltip shows this same hit chance for the first visible fighter on the line, and "no target" when there is none.
- **Throwing**: the maximum range is `5 + STR_mod` (minimum 1) and the accuracy is `95 + 3 * DEX_mod - 10 * distance`, clamped to 5..99, both from effective attributes (gear included). A throw near the maximum can fall short (25% one tile before, 50% at the maximum); a miss deflects the item one tile. An item thrown at a wall lands on the last open tile before it. A thrown item that lands on a fighter resolves as an attack with the item's own weapon stats for accuracy, crit and dice (1d2 with none), never the wielded weapon's; damage adds STR_mod. Potions apply their effect on a hit.
