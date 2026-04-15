# Race & Class System

## Overview

Two separate, composable axes for all entities (players AND enemies).

- **Race** (mandatory): base attributes, HP/MP base values and growth rates,
  glyph/color defaults, and a `classRestriction` (include/exclude mode)
  controlling which classes are allowed.
- **Class** (optional): identity-only for now (no stat bonuses or abilities).

## Design Philosophy

### Race = Permanent Identity

Races define **inherent, hard-to-replicate uniqueness**:

- Starting attribute spread (STR/DEX/CON/INT/WIS/CHA base values)
- Passive abilities (e.g. Troll regeneration, Elf darkvision)
- Non-standard equipment slots (e.g. horns replacing a head slot, extra pair
  of feet, tail slot) — creating genuinely distinct gear interactions
- Unique racial abilities

Some racial traits may be temporarily approximated through gameplay (a potion
of regeneration mimics Troll regen, mutations could grant new body parts), but
it should be very difficult to impossible to fully replicate race B while
playing race A. Race is a long-term commitment.

### Class = Starting Point

Classes define **a head start that is mostly replicable through play**:

- Starting equipment loadout (Warrior starts with a sword, Mage with a staff)
- Skill and proficiency bonuses (Warrior has higher melee proficiency, Mage
  has higher arcane proficiency) — other classes can reach the same levels,
  but the starting class learns its specialty faster
- Possibly 1–2 special starting items not found in dungeons, as a small
  lasting perk for the choice

Nothing a class provides is *entirely* exclusive — a Rogue could eventually
learn heavy armor proficiency, a Warrior could study magic — but the class
determines where you start on those curves and how efficiently you progress
along them.

## Data Files

- Races: `src/content/races.ts`
- Classes: `src/content/classes.ts`

## Fighter Integration

The `Fighter` component stores `raceId` (required) and `classId` (optional).
HP/MP are derived from race values via `deriveMaxHp(raceId, attrs, level)` and
`deriveMaxMp(raceId, attrs, level)`.

## Compatibility Matrix

Races define a `classRestriction` with include/exclude mode controlling which
classes are valid. See `isClassAllowed()`, `requiresClass()`, and
`getValidClassIds()` in `src/types/race.ts`.

## Enemy Generation

Enemy generation in `populateRoom()` is fully procedural: it builds all valid
race×class combinations and picks randomly from the pool.

## Current Content

| Race | HP Regen | MP Regen | Notes |
|------|----------|----------|-------|
| Human | 0.50 | 0.30 | Balanced, all classes allowed |
| Dwarf | 0.60 | 0.15 | High CON, restricted classes |
| Elf | 0.30 | 0.50 | High DEX/INT, restricted classes |
| Orc | 0.55 | 0.10 | High STR, restricted classes |
| Troll | 0.80 | 0.05 | Classless (no class allowed), fast HP regen |
| Construct | 100.00 | 0.00 | Test entity, extreme HP regen (training dummies) |

| Class | Notes |
|-------|-------|
| Warrior | Identity-only |
| Rogue | Identity-only |
| Mage | Identity-only |
