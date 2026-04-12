---
status: done
created: 2025-04-12
last-updated: 2025-04-13
depends-on: [expanded-attributes]
blocks: []
---

# Race & Class System

Two separate, composable axes for entity identity. Race defines
*what you are* (physical chassis), class defines *what you do*
(trained role). Both apply to players AND enemies symmetrically.

## Confirmed Decisions

1. **Races at launch:** Human, Dwarf, Elf (playable) + Orc, Troll (all entities).
2. **Classes at launch:** Warrior, Rogue, Mage. Identity only — no abilities yet.
3. **Racial traits:** Deferred. Races are base attributes + growth only.
4. **Class abilities:** Deferred. Classes will be tied to future skill system.
5. **Compatibility matrix:** `{ mode: 'include' | 'exclude', classIds: string[] }`.
   - `include: []` = no classes allowed (Troll).
   - `exclude: []` = all classes allowed (Human, Dwarf, Elf, Orc).
6. **Character creation:** No UI. Player hardcoded to Human Warrior for now.
7. **Enemy generation:** Full procedural. All valid race×class combos can spawn.
   Human/Dwarf/Elf enemies are intentional.
8. **Slot restrictions:** Reject at equip-time, but all races have same slots for now.
9. **Stat growth:** Stored on race, applied on level-up (deferred until level-up system exists).
   For now, entities use race.baseStats at creation.

## Checklist

- [x] Update plan with confirmed decisions
- [x] Create Race type + race definitions (`src/content/races.ts`)
- [x] Create Class type + class definitions (`src/content/classes.ts`)
- [x] Add raceId/classId to Fighter component + serialization
- [x] Update builders: derive stats from race data, accept raceId/classId
- [x] Replace BASE_HP/MP/GROWTH constants with race values in builders
- [x] Rewrite enemy templates as race-based
- [x] Rewrite player template as race+class
- [x] Update enemy generation in Game.populateRoom() — procedural race×class
- [x] Update test room dummy templates — use construct race + attributeOverrides
- [x] Add compatibility validation in builders (E3 fix)
- [x] Update existing tests for new builder signatures
- [x] Add new tests for race/class system (25 tests)
- [x] Build + verify (217 tests pass, clean build)
- [x] Peer review + address findings (E1/E2/E3)
- [x] Update docs (features.md, architecture.md, codebase.md)
- [x] Enforce classless restriction: races with valid classes require a classId
- [x] Remove dead orc/troll entries from enemies.ts (procedural gen replaces them)
- [x] Add HMR hot-reload accept to races.ts and classes.ts
- [x] Separate content data from interfaces: Race/GameClass types → src/types/, helpers → registry
- [x] Centralize content registration in loader.ts (content files are now pure data exports)
