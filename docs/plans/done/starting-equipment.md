# Starting Equipment per Class

## Goal

Each class should spawn with thematic starting equipment instead of the current hardcoded iron dagger for everyone. The equipment loadout is defined on the `GameClass` data and applied automatically during player creation.

## Current State

- `GameClass` only has `id` and `name` — no equipment data.
- `game.ts` hardcodes an iron dagger as starting equipment in both `generateLevel()` (new game) and `setupTestRoom()`.
- Items are created via `materialItem(baseTypeId, materialId)` → `EntityTemplate`.
- Equipment is applied by spawning the item entity, removing its position, and setting the slot directly on the player's `Equipment` component.

## Design

### Data model

Add a `startingEquipment` array to `GameClass`:

```ts
interface StartingEquipmentEntry {
  baseTypeId: string;   // e.g. 'longSword', 'robe'
  materialId: string;   // e.g. 'iron', 'cloth'
}

interface GameClass {
  id: string;
  name: string;
  startingEquipment: StartingEquipmentEntry[];
}
```

Each entry maps to a `materialItem(baseTypeId, materialId)` call. The slot is already determined by the base type — no need to specify it in the data.

### Thematic loadouts

| Class   | Equipment                                              |
|---------|--------------------------------------------------------|
| Warrior | Iron Long Sword, Iron Buckler, Iron Armor, Iron Helmet |
| Rogue   | Iron Dagger, Leather Boots, Leather Gloves             |
| Mage    | Wood Club, Cloth Robe, Cloth Hat                       |

### Equip helper

Extract the repeated spawn-remove-equip pattern from `game.ts` into a reusable helper:

```ts
function equipStartingItems(world: World, playerId: EntityId, classId: string, pos: Position): void;
```

This function:
1. Iterates `entries`.
2. Calls `materialItem(baseTypeId, materialId)` for each.
3. Spawns the item entity at the player's position.
4. Removes the item's position component (not on ground).
5. Sets the appropriate equipment slot on the player.

### Integration points

- **`game.ts` — `generateLevel()`**: Replace hardcoded dagger block with a call to `equipStartingItems`, reading the class's `startingEquipment` from the registry.
- **`game.ts` — `setupTestRoom()`**: Same replacement.
- **Character creation UI**: Optionally show starting equipment on the class selection panel (nice-to-have, not required).

## Subtasks

- [x] Add `StartingEquipmentEntry` type and update `GameClass` interface in `src/types/class.ts`
- [x] Add `startingEquipment` arrays to each class in `src/content/classes.ts`
- [x] Create `equipStartingItems` helper in `src/game/entity.ts`
- [x] Replace hardcoded dagger in `game.ts` `generateLevel()` with helper call
- [x] Replace hardcoded dagger in `game.ts` `setupTestRoom()` with helper call
- [x] Add unit tests for `equipStartingItems` helper (6 tests)
- [ ] Update character creation UI to show starting equipment preview (nice-to-have, deferred)
- [x] Update docs (features.md)
