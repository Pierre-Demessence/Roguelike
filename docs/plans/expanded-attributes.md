---
status: draft
created: 2025-04-11
last-updated: 2025-04-12
depends-on: []
blocks: [race-class, material-system]
---

# Expanded Attributes

Expand the attribute model from 3 stats (STR/DEX/INT) to 8
(STR/DEX/INT/CON/AGI/WIL/PER/LCK), redesign all combat formulas
from first principles, and implement the full damage pipeline.

> **Note:** All existing prototype code (formulas, stat values,
> builders, combat logic) is scaffolding. This plan redesigns
> from scratch per `docs/design/combat-attribute-system.md`.

## Design Reference

All formulas and decisions are confirmed in the master design doc:
`docs/design/combat-attribute-system.md`

Key confirmed decisions:

- **Modifier:** `stat - 10` (no D&D halving)
- **Stat floor:** effective stat clamped to `max(1, value)`
- **Hit resolution:** `clamp(50 + (Acc - Def) × 2.5, 5, 100)` percentage
- **HP:** `max(1, BASE_HP + level × (HP_GROWTH + max(0, CON_mod)))`
- **Damage pipeline:** Raw → Crit → Block → Armor → Resist → Min 1
- **Crits:** before armor, weapon-variable params
- **Block:** hybrid (chance per attack, limited by shield type)
- **Shields:** self-sufficient (no attribute contribution)
- **Armor:** equipment only (CON = HP, not DR)
- **Weapon bypass:** `armorPenFlat`, `armorPenPercent`, `blockBypass`
- **FOV:** `10 + PER_mod`
- **No save migration** (pre-V1, old saves can break)

## Requirements (EARS)

- THE SYSTEM SHALL define eight ability scores:
  STR, DEX, INT, CON, AGI, WIL, PER, LCK.
- THE SYSTEM SHALL derive a modifier for each score via `stat - 10`.
- THE SYSTEM SHALL clamp effective stats to minimum 1 after all modifiers.
- WHEN computing max HP, THE SYSTEM SHALL use
  `max(1, BASE_HP + level × (HP_GROWTH + max(0, CON_mod)))`.
- WHEN computing max MP, THE SYSTEM SHALL use
  `max(1, BASE_MP + level × (MP_GROWTH + max(0, INT_mod)))`.
- WHEN computing hit chance, THE SYSTEM SHALL use
  `clamp(50 + (accuracy - defense) × 2.5, 5, 100)` as a percentage.
- WHEN computing accuracy, THE SYSTEM SHALL use
  `DEX_mod + weapon.accuracyBonus`.
- WHEN computing evasion (defense), THE SYSTEM SHALL use
  `AGI_mod + equipment.evBonus`.
- WHEN computing melee damage, THE SYSTEM SHALL add `STR_mod`.
- WHEN computing crit chance, THE SYSTEM SHALL use
  `weapon.baseCritChance + DEX_mod × 0.5 + LCK_mod × 0.25`.
- WHEN a crit occurs, THE SYSTEM SHALL multiply damage BEFORE armor.
- WHEN computing block, THE SYSTEM SHALL check shield block chance
  if `blocks_remaining > 0`, reduce damage by `shield.blockValue`.
- WHEN a weapon has `blockBypass > 0`, THE SYSTEM SHALL roll bypass
  chance before the block check.
- WHEN computing armor reduction, THE SYSTEM SHALL apply percent
  penetration first, then flat: `max(0, armor × (1 - pen%) - penFlat)`.
- THE SYSTEM SHALL ensure minimum 1 damage on any hit that passes
  all reduction layers.
- WHEN computing FOV radius, THE SYSTEM SHALL use `10 + PER_mod`.
- THE SYSTEM SHALL expose all 8 modifiers in `CombatStats`.

## Changes

### 1. `src/config/constants.ts` — Combat constants

Add all formula constants in one place:

```typescript
export const BASE_HP = 20;
export const BASE_MP = 10;
export const HP_GROWTH = 3;
export const MP_GROWTH = 2;
export const MIN_STAT = 1;
export const MIN_MAX_HP = 1;
export const CRIT_PER_DEX = 0.5;
export const CRIT_PER_LCK = 0.25;
export const BASE_FOV_RADIUS = 10;
export const FOV_PER_PER = 1;
export const HIT_CHANCE_PER_POINT = 2.5;
export const MIN_HIT_CHANCE = 5;
export const BASE_HIT_CHANCE = 50;
```

Remove old `FOV_RADIUS = 80` and any prototype combat constants.

### 2. `src/components/fighter.ts` — 8-stat Attributes

Rewrite `Attributes` interface:

```typescript
export interface Attributes {
  str: number;
  dex: number;
  int: number;
  con: number;
  agi: number;
  wil: number;
  per: number;
  lck: number;
}
```

**Remove dead fields from Fighter:**

- Remove `baseEv` — evasion is now purely `AGI_mod + equipment.evBonus`
- Remove `baseAc` — armor is equipment-only per design doc
- Remove `accuracyBonus`, `damageDice`, `damageSides`, `damageBonus`
  (unarmed stats) — these move to a default "unarmed" weapon template

**Add:**

- `level: number` — entity level, default 1. Stub for HP/MP formula.
  Full leveling system is future work.
- `blocksRemaining: number` — per-turn block count, reset each turn.

Update `FighterDef` if needed. No save migration — old saves break.

### 3. `src/mechanics/dice.ts` — Modifier formula

Update `attributeModifier()` to `stat - 10` (no halving):

```typescript
export function attributeModifier(stat: number): number {
  return stat - 10;
}
```

Add stat clamping utility:

```typescript
export function clampStat(value: number): number {
  return Math.max(MIN_STAT, value);
}
```

### 4. `src/mechanics/combat.ts` — Full combat redesign

Rewrite from scratch:

- **`CombatStats`**: all 8 modifiers, derived values (accuracy,
  defense, critChance, maxHp, maxMp, fovRadius).
- **`computeCombatStats()`**: uses new modifier formula, pulls from
  all 8 attributes + equipment.
- **`computeHitChance(accuracy, defense)`**: percentage model.
- **`meleeAttack()`**: full pipeline (hit → raw → crit → block →
  armor with penetration → resist → min 1).
- **Block tracking**: `blocks_remaining` per turn per entity.
- **Weapon bypass**: `blockBypass` and `armorPen` properties.

### 5. `src/components/item.ts` or weapon component — Weapon properties

Add to weapon data model:

```typescript
armorPenFlat?: number;     // default 0
armorPenPercent?: number;  // default 0
blockBypass?: number;      // default 0 (percentage)
baseCritChance?: number;   // per weapon type
critMultiplier?: number;   // per weapon type
```

### 6. `src/content/builders.ts` — Adapt builders for 8 stats

- Require all 8 attributes in `EnemyInput` / `PlayerInput`.
- HP derivation: `max(1, BASE_HP + level × (HP_GROWTH + max(0, CON_mod)))`.
  Use placeholder `BASE_HP = 20`, `HP_GROWTH = 3` constants.
  (Race/class plan replaces these with `race.baseHp` + `race.hpGrowth`.)
- MP derivation: same pattern with `BASE_MP`, `INT_mod`.
- Remove old `HP_PER_STR`, `MP_PER_INT` constants.
- **Keep current builder structure** (`enemy()`, `player()`, etc.) —
  the race/class plan handles the `creature()` unification later.

### 7. `src/content/enemies.ts` — Enemy templates

Redesign Orc and Troll with all 8 stats. Values should make
mechanical sense with the new formulas:

- Orc: STR-focused melee (high STR, decent CON, low INT/WIL)
- Troll: tank (very high STR/CON, low everything else)

### 8. `src/content/player.ts` — Player template

Balanced 8-stat starting values. Human baseline ~10 across the
board with slight variation.

### 9. `src/systems/fov.ts` — Dynamic FOV

Replace hardcoded `FOV_RADIUS` with `BASE_FOV_RADIUS + PER_mod`.
FOV computation reads PER from the entity's attributes.

### 10. `src/content/items.ts` — Weapon and shield templates

Add `baseCritChance`, `critMultiplier`, and bypass properties to
existing weapon templates. Add shield templates with `blockChance`,
`blockValue`, `maxBlocksPerTurn`.

**Keep current item structure** (hardcoded items, not base type ×
material). The material system plan handles the decomposition later.
This step just adds the new fields to existing items.

### 11. Tests

- `attributeModifier()`: confirms `stat - 10`
- `clampStat()`: confirms floor at 1
- `computeHitChance()`: 50% at equal, 5% floor, 100% ceiling
- `computeCombatStats()`: all 8 modifiers correct, derived stats
- `meleeAttack()` pipeline: hit, miss, crit, block, armor, min 1
- HP derivation: level scaling, CON_mod floored at 0, maxHP floor at 1
- FOV: `10 + PER_mod`
- Weapon bypass: armorPen and blockBypass applied correctly
- Block limits: exhausted blocks skip block check

### 12. UI updates (if stat display exists)

Show all 8 attributes in character panel. Show derived combat
stats (accuracy, defense, crit chance, etc.).

## Out of Scope

- Race/class system (next plan)
- Material system (third plan)
- Magic/spell system (WIL/INT effects beyond HP/MP)
- Stealth/detection (PER beyond FOV)
- Speed/initiative system (AGI beyond evasion)
- Save migration (pre-V1)

## Checklist

- [x] Add combat constants to `src/config/constants.ts`
- [x] Rewrite `Attributes` interface (8 fields)
- [x] Update `attributeModifier()` to `stat - 10`
- [x] Add `clampStat()` utility
- [x] Redesign `CombatStats` and `computeCombatStats()`
- [x] Implement percentage hit resolution
- [x] Implement full damage pipeline (crit → block → armor → min 1)
- [x] Add weapon bypass properties (`armorPen`, `blockBypass`)
- [x] Add shield/block data model and per-turn tracking
- [x] Redesign builders: HP/MP from level + CON/INT
- [x] Update enemy templates (all 8 stats)
- [x] Update player template (all 8 stats)
- [x] Update weapon templates (crit params, bypass)
- [x] Add shield templates
- [x] Dynamic FOV from PER
- [x] Write tests for all new formulas
- [x] Update UI stat display (if applicable)
- [x] Verify build + all tests pass
