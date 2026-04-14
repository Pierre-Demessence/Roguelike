# Combat Design Decisions

All open questions resolved 2025-04-12. Rationale preserved below.

## 1. Modifier formula → `stat - 10`

Every point counts. No D&D-style halving. A stat of 10 = +0 (neutral
human baseline), 14 = +4, 6 = -4. Simpler to reason about and every
race/class modifier point is meaningful.

## 2. Hit floor → 5%, no hit ceiling

- **Floor 5%:** Even the most evasive target can be hit. Prevents
  invincibility.
- **No ceiling:** 100% hit rate is achievable. Missing a rat as a
  level 50 warrior is frustrating, not dramatic. Asymmetric by design:
  defense has a floor (always hittable), offense has no cap (skill
  guarantees hits).

## 3. Armor break → No

No global armor break mechanic. Block, armor, and resist can each
fully negate an attack (0 damage) — this is intentional power
progression (a knight should shrug off rats). Armor break may appear
later as a weapon property or enchantment, not a global mechanic.
If armor stacking trivializes mid-level enemies, a hardiness cap
(ToME4-style) is the designated safety valve.

## 4. Crit timing → Before armor

Raw → Crit → Block → Armor → Resist. Crits punish
armored targets. Armor still helps but crits have teeth.

## 5. Block model → Hybrid

Block chance checked per attack, limited by shield type (buckler:1,
kite:2, tower:3 blocks/turn). Creates tactical positioning depth.

## 6. Block stat → Shields are self-sufficient

Block chance and block value come from **the shield itself** plus
future shield skill. NO attribute feeds into blocking. Each stat
has ONE combat job — tying STR/DEX to shields would make them too
dominant. Shield proficiency comes from skill investment, not from
having high STR or DEX.

## 7. Armor → Equipment only

CON governs HP/resilience, not damage reduction. Armor comes from
gear. Race traits ("thick skin") may grant innate armor as a racial
passive, but that's race-specific, not stat-derived.

## 8. FOV → base 10 + PER_mod

`FOV_RADIUS = 10 + PER_mod`. At PER 10 (neutral), FOV = 10 tiles.
1 PER = 1 tile of vision range. Clean, tangible.
