# Attributes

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

## Attribute Philosophy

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

## Stat Scale and Modifier Formula

**`modifier(stat) = stat - 10`. No halving.**

- Baseline of 10 = normal human (+0 modifier)
- Every point above 10 is a +1 bonus, every point below is a -1 penalty
- No "dead" points like D&D's even/odd system
- Stat 14 = +4, stat 6 = -4

## Stat Floor

**Effective stat minimum = 1.**

After all modifiers (race, equipment, buffs, debuffs, curses), the
final effective stat is clamped to `max(1, effectiveStat)`. A stat of
1 gives modifier = -9, which is brutal but valid. The engine applies
the floor — debuffs stack freely without special-casing.

## One Stat, One Combat Job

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

## HP / MP Derivation

**Race-provided base + per-level scaling.**

```
maxHP = max(1, race_base_hp + level × (HP_GROWTH + max(0, CON_mod)))
maxMP = max(1, race_base_mp + level × (MP_GROWTH + max(0, INT_mod)))
```

- **Race base:** each race provides a base HP and MP pool.
- **Per-level growth:** `HP_GROWTH + max(0, CON_mod)` HP per level. At CON 10
  (mod 0), +3 HP/level. At CON 14 (mod +4), +7 HP/level.
- **CON_mod floored at 0:** negative CON modifiers do not reduce HP
  growth — the minimum per-level gain equals the race's base
  HP_GROWTH. This preserves race identity (a tough race always
  outscales a fragile one). CON investment purely boosts HP.
  Final maxHP also floored to 1 as a safety net.
- **MP identical pattern:** INT_mod instead of CON_mod.
