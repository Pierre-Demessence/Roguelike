# Race & Class System

## Overview

Two separate, composable axes for all entities (players AND enemies).

- **Race** (mandatory): base attributes, HP/MP base values and growth rates,
  glyph/color defaults, and a `classRestriction` (include/exclude mode)
  controlling which classes are allowed.
- **Class** (optional): identity-only for now (no stat bonuses or abilities).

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

| Race | Notes |
|------|-------|
| Human | Balanced, all classes allowed |
| Dwarf | High CON, restricted classes |
| Elf | High DEX/INT, restricted classes |
| Orc | High STR, restricted classes |
| Troll | Classless (no class allowed) |
| Construct | Test entity (test dummies) |

| Class | Notes |
|-------|-------|
| Warrior | Identity-only |
| Rogue | Identity-only |
| Mage | Identity-only |
