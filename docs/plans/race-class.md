---
status: draft
created: 2025-04-12
last-updated: 2025-04-12
depends-on: [expanded-attributes]
blocks: []
---

# Race & Class System

Two separate, composable axes for entity identity. Race defines
*what you are* (physical chassis), class defines *what you do*
(trained role). Both apply to players AND enemies symmetrically.

> **Depends on:** Expanded Attributes must land first — race
> provides base HP/MP and stat modifiers that feed the attribute
> formulas.
>
> **Save compatibility:** Pre-V1 — old saves can break freely.
> No migration needed.

## Design Reference

Source material: `docs/IDEA-BOX.md` ("Race & Class system" entry),
`docs/design/combat-attribute-system.md` (HP derivation, stat floor).

## Core Concepts

### Race (mandatory for all entities)

Every entity has exactly one race. Race defines the physical chassis:

| Property | Example |
|----------|---------|
| **Base HP** | Dwarf: 25, Elf: 15, Human: 20 |
| **Base MP** | Dwarf: 5, Elf: 15, Human: 10 |
| **HP growth** | Dwarf: 4, Elf: 2, Human: 3 |
| **MP growth** | Dwarf: 1, Elf: 3, Human: 2 |
| **Base stats** | Human: all 10; Goblin: STR 8, DEX 12, AGI 13, ... |
| **Stat growth (per level)** | Goblin: STR +0.3, DEX +0.4, AGI +0.5, ... |
| **Stat modifiers** | Dwarf: STR+2, CON+2, AGI-2 |
| **Passive traits** | Darkvision, poison resist, regeneration |
| **Slot restrictions** | Horns → no helmet slot |
| **Visual identity** | Glyph character, sprite, size category |
| **Playable flag** | `true` for player-selectable, `false` for enemy-only |

Race provides **all** stat and HP/MP growth. Classes do not contribute
to stat growth (classes are about skills and abilities).

- **Base stats:** starting attribute values at level 1.
- **Stat growth:** fractional per-level attribute increase.
  `finalStat = race.baseStat[stat] + floor(level × race.statGrowth[stat])`,
  clamped to `max(1, ...)` in `computeCombatStats()`.
- **HP/MP growth:** per-level HP/MP increase (before CON/INT mod).
- **Stat modifiers** are additive bonuses applied at creation
  (Dwarf STR+2 means base STR 10 → 12). These are separate from
  per-level growth.

### Class (optional)

Entities may have zero or one class. Classless entities (wolves,
slimes, oozes) are race-only — their combat identity comes entirely
from racial traits and stats.

| Property | Example |
|----------|---------|
| **Skill bonuses** | Warrior: Sword+2, Blocking+1 |
| **Starting equipment** | Warrior: Iron Sword + Shield |
| **Combat techniques** (future) | Cleave, Shield Bash, Backstab |
| **Playable flag** | `true` for player-selectable |

Classes do **not** provide stat or HP/MP growth — they define what
skills, techniques, and equipment an entity uses. Stat growth is
purely race-driven (see below).

### Compatibility Matrix

Not all race-class combinations are valid. Same architecture as
material compatibility (see `docs/plans/material-system.md`):

- Races define allowed **class categories** (e.g., Humanoid races
  allow Warrior, Mage, Rogue; Beast races allow none)
- Optional per-class exclusions (e.g., Undead can be Warrior but
  not Priest)
- Enemy-only combinations exist (Orc Shaman) that aren't
  player-selectable

### Player-Enemy Symmetry

The same Race/Class system is used for ALL entities:

| Current Prototype | New System |
|-------------------|------------|
| `enemy("Orc", { str: 12, ... })` | `creature({ race: "orc", class: "warrior" })` |
| `enemy("Troll", { str: 16, ... })` | `creature({ race: "troll" })` — classless |
| `player({ str: 12, ... })` | `creature({ race: "human", class: "warrior" })` + player tag |

Adding a new race automatically makes it available for enemies.
Setting `playable: true` makes it selectable by the player.

**Player stat growth:** the player uses `race.statGrowth` like all
entities — no manual stat allocation on level up. The player's race
provides a balanced growth curve. A "choose stat points on level up"
system is explicitly deferred to a future plan.

## Interaction with Expanded Attributes

### HP/MP derivation (confirmed in attribute plan)

The expanded-attributes plan uses placeholder constants:

```typescript
BASE_HP = 20  // → replaced by race.baseHp
BASE_MP = 10  // → replaced by race.baseMp
HP_GROWTH = 3 // → replaced by race.hpGrowth
MP_GROWTH = 2 // → replaced by race.mpGrowth
```

This plan replaces those placeholders with race values.

### Stat computation

Race provides base stats, additive stat modifiers, and per-level
growth. The full computation for each attribute:

```
rawStat = race.baseStat[stat] + race.statMods[stat] + floor(level × race.statGrowth[stat])
// No clamping here — clamping happens in computeCombatStats()
```

For the player: `race.baseStat` values are chosen during character
creation. For enemies: predefined per-race.

HP and MP growth is also race-provided:

```
maxHP = max(1, race.baseHp + level × (race.hpGrowth + max(0, CON_mod)))
maxMP = max(1, race.baseMp + level × (race.mpGrowth + max(0, INT_mod)))
```

The stat floor (`max(1, ...)`) is NOT applied during creation —
it's applied once inside `computeCombatStats()` after ALL modifiers
(race + equipment + buffs + debuffs) are summed.

### FOV

Race traits can modify FOV:

```
fovRadius = BASE_FOV_RADIUS + PER_mod + race.fovBonus
```

Example: a race with Darkvision might get `fovBonus: 3`.

## Open Questions

These need brainstorming before implementation (same process as
attributes):

1. **How many races should exist at launch? What are they?**
   Candidates: Human, Dwarf, Elf, Orc, Goblin, Troll, Undead,
   Halfling, Lizardfolk, Ratfolk. Which are playable?

2. **How many classes at launch?**
   Candidates: Warrior, Rogue, Mage, Ranger, Priest. Or fewer?

3. **Racial trait system — how complex?**
   Simple flat bonuses? Or a trait registry with effects?
   (darkvision = FOV bonus, regeneration = HP/turn, poison resist
   = damage reduction vs poison type)

4. **Class abilities — passive only or active too?**
   Passive bonuses are simpler (skill mods, growth mods). Active
   abilities (Cleave, Shield Bash) need an ability system.

5. **Compatibility matrix implementation — how?**
   Hard-coded allowlists? Tag-based categories? Data-driven?

6. **Character creation flow for player?**
   Pick race → pick class → allocate stats? Or preset builds?

7. **Enemy generation — how do race+class combine?**
   Template per combo? Or procedural (pick race, pick class,
   compute stats)?

8. **Slot restrictions — how do they interact with inventory?**
   Filter at equip-time (can't equip helmet → slot exists but
   rejects)? Or remove slot entirely from Equipment component?

## Preliminary Changes

*These will be refined after brainstorming resolves open questions.*

### Data model

```typescript
interface Race {
  id: string;
  name: string;
  baseHp: number;
  baseMp: number;
  hpGrowth: number;
  mpGrowth: number;
  baseStats: Record<keyof Attributes, number>;
  statGrowth: Partial<Record<keyof Attributes, number>>;  // per-level fractional growth
  statMods: Partial<Record<keyof Attributes, number>>;     // additive bonuses at creation
  traits: string[];       // trait IDs
  slotRestrictions: EquipmentSlot[];  // slots this race CANNOT use
  fovBonus: number;
  glyph: string;
  fgColor: string;
  playable: boolean;
}

interface Class {
  id: string;
  name: string;
  skillBonuses: Record<string, number>;  // future skill system
  playable: boolean;
}
```

### Files to create/modify

- `src/content/races.ts` — Race definitions
- `src/content/classes.ts` — Class definitions
- `src/components/race.ts` — Race component (stores race ID on entity)
- `src/components/class.ts` — Class component (stores class ID)
- `src/content/builders.ts` — Replace `enemy()`/`player()` with
  `creature()` builder that reads race/class
- `src/content/enemies.ts` — Rewrite as race+class combinations
- `src/content/player.ts` — Rewrite as race+class selection
- `src/mechanics/combat.ts` — Read race/class for stat computation
- `src/systems/fov.ts` — Read race fovBonus

### Interaction with material system

Races don't directly interact with the material system. However,
enemy equipment (IDEA-BOX: "Enemy equipment system") uses BOTH
systems: enemies are race+class entities that are then equipped
with material×type items scaled to floor difficulty.

## Checklist

*Preliminary — will be updated after brainstorming.*

- [ ] Brainstorm and confirm: race list, class list, traits
- [ ] Design Race data model
- [ ] Design Class data model
- [ ] Implement race/class components
- [ ] Implement compatibility matrix
- [ ] Rewrite builders: `creature()` from race+class
- [ ] Create race definitions
- [ ] Create class definitions
- [ ] Rewrite enemy templates as race+class combos
- [ ] Rewrite player creation as race+class selection
- [ ] Wire race.baseHp/baseMp and race.hpGrowth/mpGrowth into HP/MP formulas
- [ ] Wire race.baseStats and race.statGrowth into stat computation
- [ ] Wire racial traits (at least passive stat bonuses)
- [ ] Wire slot restrictions
- [ ] Update FOV for race fovBonus
- [ ] Tests
- [ ] Update UI for race/class display
- [ ] Verify build + all tests pass
