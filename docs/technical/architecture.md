# Game Architecture

## Overview

The game uses an Entity-Component-System (ECS) pattern centered on a `World`
class that owns all component data. Entities are plain numeric IDs (`EntityId`);
components are stored in typed `ComponentStore<T>` instances; boolean flags are
`TagStore` instances. Both are managed via a generic registration system.

For project-agnostic ECS engine primitives, see [ECS Engine Documentation](ecs/README.md).

For game design docs, see [Race & Class](../design/race-class.md), [Material System](../design/material-system.md), [Combat & Attributes](../design/combat/README.md).

## Sub-documents

| Document | Contents |
|---|---|
| [World, Entities & Factories](world.md) | World class, component/tag stores, entity lifecycle, factories, builder functions |
| [Systems, Events & Turn Flow](systems.md) | System interface, scheduler, registered systems, event bus, turn flow, level transitions, spatial index, query DSL |
| [Rendering & UI](rendering.md) | Renderer hierarchy (ASCII/Tile), toggle mechanism, floating panel system, UI layer strategy |

## Player Identity Tags

Four tags separate the roles previously conflated by a single `playerId`:

| Tag | Store | Cardinality | Purpose |
|-----|-------|-------------|---------|
| `PlayerTag` | `world.players` | Exactly one | The hero — FOV origin, AI chase target, death = game over, UI panels |
| `PlayerControlledTag` | `world.playerControlled` | One or more | Entities that can receive player input (hero + summons) |
| `ActiveTurnTag` | `world.activeTurn` | Exactly one | Entity receiving input RIGHT NOW |
| `CameraTargetTag` | `world.cameraTarget` | Exactly one | Entity the renderer centers the viewport on |

### Which field to use in systems

| System | Uses | Why |
|--------|------|-----|
| `player-action.ts` | `ctx.activeEntityId` | Input goes to whichever entity has the turn |
| `fov.ts` | `ctx.playerId` | FOV always originates from the hero |
| `ai.ts` | `ctx.playerId` | AI chases and targets the hero |
| `render.ts` | `world.cameraTarget` | Camera follows the tagged entity |
| `base-renderer.ts` | `cameraTarget` param | Centers viewport on the passed entity |

In normal play (no summons), all four tags are on the hero and
`activeEntityId === playerId`. The system behaves identically to
the original single-`playerId` design.

## Combat Interfaces

Canonical TypeScript interfaces for combat-related data. All plans
and implementations MUST use these shapes.
See [Combat & Attribute System Design](../design/combat/README.md) for the
game design rationale behind these structures.

`computeCombatStats(world, entityId)` in `src/mechanics/combat.ts` derives the full
`CombatStats` bag from base Fighter attributes + equipment bonuses. All downstream
consumers (hit resolution, damage pipeline, UI stat display) read from this bag.

```typescript
interface WeaponStats {
  accuracyBonus: number;
  damageDice: number;
  damageSides: number;
  damageBonus: number;         // flat bonus (from material, enchants, etc.)
  baseCritChance: number;
  critMultiplier: number;
  armorPenFlat: number;        // default 0
  armorPenPercent: number;     // default 0
  blockBypass: number;         // default 0 (percentage)
  twoHanded: boolean;          // default false
}

interface ArmorStats {
  acBonus: number;
  evBonus: number;             // can be negative (heavy armor penalty)
}

interface ShieldStats {
  blockChance: number;         // percentage per attack
  blockValue: number;          // flat damage absorbed
  maxBlocksPerTurn: number;    // buckler:1, kite:2, tower:3
}

interface EquipRequirements {
  str?: number;
  dex?: number;
  int?: number;
  agi?: number;
}

interface Equippable {
  slot: EquipmentSlot;         // preferred/default slot
  weaponStats?: WeaponStats;
  armorStats?: ArmorStats;
  shieldStats?: ShieldStats;
  requirements?: EquipRequirements;
}

interface CombatStats {
  strMod: number; dexMod: number; intMod: number; conMod: number;
  agiMod: number; wilMod: number; perMod: number; lckMod: number;
  maxHp: number;               // max(1, base + level × (growth + max(0, CON_mod)))
  maxMp: number;               // max(1, base + level × (growth + max(0, INT_mod)))
  accuracy: number;            // DEX_mod + weapon.accuracyBonus
  evasion: number;             // AGI_mod + Σ(equipment.evBonus)
  totalArmor: number;          // Σ(equipment.acBonus)
  critChance: number;          // weapon.baseCrit + DEX_mod × K + LCK_mod × J
  fovRadius: number;           // BASE_FOV + PER_mod
  weapon: WeaponStats;
  weaponName?: string;
  offHandWeapon: WeaponStats | null;
  offHandWeaponName?: string;
  shield: ShieldStats | null;
  shields: ShieldStats[];
}
```

**Rules:**

- Stat clamping (`max(1, effectiveStat)`) happens ONCE inside
  `computeCombatStats()`, after summing base + race + equipment + buffs.
- `baseEv` and `baseAc` do NOT exist on Fighter — all evasion comes
  from attributes and equipment.
- `level` is a field on Fighter (default 1, stub until leveling system).
- One-handed weapons, shields, and rings derive valid paired slots at runtime
  via `getEquippableSlots()`: either hand is valid for one-handed
  weapons/shields, and either ring slot is valid for rings. Two-handed weapons
  remain canonical to `MainHand` and reserve `OffHand` through equip conflict
  logic and UI ghosting.
- Equipped items can move or swap directly between compatible paired slots via
  `moveEquipment`; incompatible swaps are rejected before equipment state is
  mutated.
- `weapon` is the main-hand weapon, else the off-hand weapon, else unarmed.
  `offHandWeapon` is populated only when both hands hold weapons, which
  triggers the second dual-wield attack and its accuracy penalty.
- `shield` is a display summary; `shields` is the full equipped shield list
  used for independent block attempts. Shield attempts are evaluated in hand
  slot order: `MainHand` then `OffHand`. UI scalar `blockChance` and
  `blockValue` show the strongest shield summary; UI `maxBlocksPerTurn` shows
  the pooled block budget.
- `blocksRemaining` is a transient field on Fighter, reset each turn to the
  sum of equipped shields' `maxBlocksPerTurn` values. The counter is a pooled
  per-turn block budget rather than a per-shield counter.

## Material × Base Type System

See [Material × Base Type System](../design/material-system.md) for the full design doc.

## Invariants

- Player entity always has: position, renderable, fighter, inventory, equipment
- Every entity has: position + renderable (at minimum)
- `Fighter.attributes` is always set on player and enemies (optional in type
  for extensibility, but always initialized by factories)
- Items removed from the floor have their position deleted (not on map,
  but still in inventory store)
- Equipment slots reference `EntityId | null` — equipped items exist in
  `equippables` and `renderables` but not in `positions`
