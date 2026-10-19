# Race and class

Two separate, composable axes for every entity (player and enemies). Data: [races.ts](../../src/content/races.ts), [classes.ts](../../src/content/classes.ts); types: [race.ts](../../src/types/race.ts), [class.ts](../../src/types/class.ts).

- **Race** (mandatory): base attributes, base HP/MP and growth per level, base HP/MP regeneration, glyph and color, a `classRestriction`, and optional opt-outs from inventory and equipment. Races also carry the range-gating fields that decide where they spawn (see [Power budget](power-budget.md)).
- **Class** (optional): a name, a display color that takes precedence over the race color, and a starting equipment loadout. A class gives no stat bonuses and no abilities; it is identity plus gear.

## Design intent

**Race is permanent identity.** A race is the inherent, hard-to-replicate part of a character: its attribute spread, its HP/MP pools and regeneration (Troll regeneration, Dwarf toughness). Playing race A should never fully replicate race B.

**Class is a starting point.** A class is a head start that play can mostly replicate: its loadout today, skill proficiencies and perks later. Nothing a class provides is exclusive, so a Rogue could learn heavy armor and a Warrior could study magic; the class decides where each curve starts.

## Content

| | Active | Commented out |
| --- | --- | --- |
| Races (17) | Human, Dwarf (playable); Orc, Troll, Goblin, Gnome, Skeleton, Ogre; the gearless creatures Bat, Slime, Construct, Spider, Rat, Snake, Bear, Scorpion, Bee | Elf, Halfling, Mummy, Minotaur, Draconian, Naga, Kobold, Centaur (8) |
| Classes (7) | Warrior, Rogue, Mage (starting loadouts), Hunter, Paladin, Necromancer, Priest (empty loadouts) | Berserker, Monk, Alchemist, Assassin, Druid, Bard, Sorcerer (7) |

Only `playable` races appear in character creation. Warrior, Rogue and Mage start with iron, leather, wood or cloth gear built from base types and materials ([Items](items.md)); the other classes start with nothing.

## Fighter integration

The `Fighter` component stores `raceId` (required) and `classId` (optional). Max HP and MP derive from the race (see [Combat](combat.md)). Actor rendering uses the class color when a class is set and the race color otherwise; a creature template may still pass an explicit `fgColor`.

## Compatibility

A race's `classRestriction` is an include or exclude list of class ids. `isClassAllowed`, `requiresClass` and `getValidClassIds` ([race.ts](../../src/types/race.ts)) evaluate it:

- `exclude` with an empty list (Human, Dwarf, Orc, Goblin, Gnome, Skeleton, Ogre): every class is allowed and a class is required.
- `include` with an empty list (Troll and the gearless creatures): no class is allowed; the race is always classless.

A race with `canHaveInventory: false` or `canHaveEquipment: false` skips those components. The nine gearless creature races set both; Troll can carry and wield. The race capability gate is authoritative: procedural enemy generation requests equipment broadly, and gated races simply do not receive it. `canHaveEquipment` implies `canHaveInventory`.

## Enemy generation

Population expands each monster entry into spawn templates ([monster-spawning.ts](../../src/map/generation/population/monster-spawning.ts)): one classless template when the race does not require a class, plus one classed template per class the race allows. Classed templates carry the same power as the classless race, since classes add no power. Enemy gear is rolled from the encounter's equipment budget, not from the class loadout ([Power budget](power-budget.md)).
