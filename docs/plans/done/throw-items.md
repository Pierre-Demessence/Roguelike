# Throw Items — Targeted Ranged Item Throwing

## Summary

Add the ability to throw inventory items at a target tile via the inventory
context menu. Depends on the **generic targeting system** defined in
[targeting-system.md](targeting-system.md). Throwing accuracy depends on DEX
(scaled by distance), throw range depends on STR, and thrown items that hit
enemies deal STR-based damage with standard dodge resolution.

## Dependencies

- **[targeting-system.md](targeting-system.md)** — provides `enterTargetingMode()`,
  `TargetingConfig`, AoE shapes, Bresenham line utilities, renderer overlays,
  and MapTooltip override. Must be implemented first (at least Phase 1–3).

## Requirements (EARS)

### Throw Action

| # | Requirement |
|---|-------------|
| W1 | THE SYSTEM SHALL add a "🎯 Throw" entry to the inventory context menu for all items. |
| W2 | WHEN the player clicks "Throw" on an inventory item, THE SYSTEM SHALL enter targeting mode configured for throwing that item. |
| W3 | WHEN a throw is confirmed on a valid tile, THE SYSTEM SHALL remove the item from the player's inventory and place it at the resolved landing tile. |
| W4 | THE SYSTEM SHALL consume one turn when a throw is executed. |

### Range & Accuracy (STR / DEX)

| # | Requirement |
|---|-------------|
| S1 | THE SYSTEM SHALL compute maximum throw range from the thrower's STR modifier: `BASE_THROW_RANGE + strMod` (clamped to a minimum of 1). |
| S2 | WHILE in targeting mode for throw, THE SYSTEM SHALL highlight a radius around the player showing maximum throw distance, so the player can see how far they can throw. |
| S3 | WHEN the player hovers a tile beyond max throw range, THE SYSTEM SHALL display "Too far" in the targeting tooltip and treat the tile as invalid. |
| S4 | IF the selected target tile is within max range, THE SYSTEM SHALL first resolve STR-based distance shortfall: if the tile is near the edge of max range, there is a chance the item falls short by 1–2 tiles along the trajectory. |
| S5 | THE SYSTEM SHALL then resolve DEX-based accuracy: compute a hit chance based on `BASE_THROW_ACCURACY + dexMod * ACCURACY_PER_DEX - distance * ACCURACY_PENALTY_PER_TILE`, clamped to `[MIN_THROW_ACCURACY, MAX_THROW_ACCURACY]`. |
| S6 | IF the DEX accuracy check fails, THE SYSTEM SHALL land the item on a random adjacent tile to the resolved target (after STR shortfall). |
| S7 | THE SYSTEM SHALL display estimated accuracy % and max range info in the targeting tooltip. |

### Combat on Impact

| # | Requirement |
|---|-------------|
| C1 | WHEN a thrown item lands on a tile occupied by a living entity, THE SYSTEM SHALL resolve a ranged hit using standard attack resolution (dodge check). |
| C2 | THE SYSTEM SHALL compute throw damage as a dice roll. If the item has `weaponStats`, use those dice; otherwise use a default `1d2 + strMod` (blunt impact). |
| C3 | WHEN a thrown item hits an entity, THE SYSTEM SHALL apply the item's offensive properties (armor penetration, block bypass) if it has `weaponStats`. |
| C4 | WHEN a thrown potion hits an entity and the attack is not dodged, THE SYSTEM SHALL apply the potion's effect on the target (e.g. heal potion heals the enemy, future acid potion deals damage). |
| C5 | THE SYSTEM SHALL emit appropriate events (`ItemThrown`, `ThrowHit`, `ThrowMiss`) and log messages for all throw outcomes. |
| C6 | WHEN a thrown item hits an entity (even accidentally due to inaccuracy), THE SYSTEM SHALL still deal damage and apply effects. |

## Current Architecture (what changes)

```
Today:
  Inventory context menu → Use / Equip / Examine / Drop
  No throw mechanics exist

After (assuming targeting-system.md is implemented):
  Inventory context menu → Use / Equip / Examine / Throw / Drop
  Throw action handler in action-executor
  Throw mechanics (range, accuracy, damage) in src/mechanics/
  Throw-specific TargetingConfig wired via enterTargetingMode()
```

## Design

### Targeting Integration

Throw uses the generic targeting system from
[targeting-system.md](targeting-system.md). The "Throw" context menu entry
calls `enterTargetingMode()` with a throw-specific `TargetingConfig`:

```ts
enterTargetingMode({
  mode: 'throw',
  label: `Throw ${itemName}`,
  origin: playerPos,
  maxRange: computeThrowRange(strMod),
  minRange: 1,
  requiresLOS: true,
  aoeShape: { type: 'single' },
  showTrajectory: true,
  showRangeOverlay: true,
  tooltipInfo: (x, y, dist) => [
    `Accuracy: ${computeThrowAccuracy(dexMod, dist!)}%`,
    `Damage: ${damageDiceLabel}`,
  ],
  onConfirm: (target) => submitAction({
    type: 'throwItem', itemIndex, targetX: target.x, targetY: target.y,
  }),
  onCancel: () => {},
});
```

### Throw Mechanics (`src/mechanics/throw.ts`)

**Constants:**

```
BASE_THROW_RANGE = 5
MIN_THROW_RANGE = 1                  // can always throw adjacent
ACCURACY_BASE = 95                   // % at distance 0
ACCURACY_PER_DEX_MOD = 3             // % per dex modifier point
ACCURACY_LOSS_PER_TILE = 10          // % lost per tile of distance
MIN_THROW_ACCURACY = 5               // floor (always 5% chance to hit)
MAX_THROW_ACCURACY = 99              // ceiling (never 100%)
DEFAULT_THROW_DICE = { count: 1, sides: 2 }  // fallback for non-weapon items
```

**`computeThrowRange(strMod: number): number`**

`max(MIN_THROW_RANGE, BASE_THROW_RANGE + strMod)`

**`computeThrowAccuracy(dexMod: number, distance: number): number`**

`clamp(ACCURACY_BASE + dexMod * ACCURACY_PER_DEX_MOD - distance * ACCURACY_LOSS_PER_TILE, MIN_THROW_ACCURACY, MAX_THROW_ACCURACY)`

**`resolveThrowLanding(targetX, targetY, trajectory, strMod, dexMod, distance, maxRange): { x, y, accurate: boolean }`**

1. **STR shortfall**: if `distance >= maxRange - 1`, there's a chance
   the item falls 1 tile short along the trajectory. Chance scales with
   how close to the limit you are.
2. **DEX accuracy**: roll against `computeThrowAccuracy()`. On miss,
   pick a random orthogonal neighbor of the resolved tile.
3. Return the resolved landing tile and whether it was accurate.

**`resolveThrowDamage(world, throwerId, itemId, targetId): AttackResult | null`**

If landing tile has a living entity:
1. Compute throw "combat stats" — use item's `weaponStats` if present, else
   `DEFAULT_THROW_DICE` + `strMod` as damage bonus.
2. Call existing `resolveAttack()` with these stats for hit/dodge/damage.
3. If the attack hits and the item has `ItemComponent.effect` (potion), apply
   the effect to the target. If dodged, the potion misses entirely.
4. Return the attack result.

### Action Type

Add to `WorldAction`:

```typescript
{ type: 'throwItem'; itemIndex: number; targetX: number; targetY: number }
```

### Action Executor (`src/systems/action-executor.ts`)

New `throwItem()` handler:

1. Validate `itemIndex` in inventory bounds.
2. Get item entity, player position, target tile.
3. Compute trajectory via `bresenhamLine()`.
4. Verify LOS via `hasLineOfSight()`.
5. Compute `maxRange` from STR, verify distance within range.
6. Resolve landing tile (STR shortfall + DEX accuracy).
7. Remove item from inventory: `inv.items.splice(itemIndex, 1)`.
8. Place item at landing tile: `world.positions.set(itemId, landing)`.
9. Check for entity at landing tile → resolve damage if present.
10. If potion + entity hit → apply potion effect, remove item entity.
11. Emit events, log messages.

### Inventory Menu Changes (`src/ui/inventory-menu-entries.ts`)

Add between "Examine" and "Drop":

```typescript
entries.push({
  label: `🎯 Throw ${item.name}`,
  action: () => enterTargetingMode({ /* throw config for this item */ }),
});
```

### Event Types

Add to `src/types/events.ts`:

```
ItemThrown      { throwerId, itemId, itemName, accurate, targetX, targetY, landingX, landingY }
```

> **Design decision**: `ThrowHit`/`ThrowMiss` events from the original spec
> were replaced by reusing existing `DamageTaken`/`AttackMissed` events with
> a `weaponName` field set to the thrown item name. This keeps the event
> system lean and the combat log listener unchanged.

## Implementation Plan (checklist)

> **Prerequisite**: The generic targeting system from
> [targeting-system.md](targeting-system.md) must be implemented first.

### Phase 1: Throw Mechanics

- [x] **1.1** Create `src/mechanics/throw.ts` — `computeThrowRange()`, `computeThrowAccuracy()`, `resolveThrowLanding()` with unit tests.
- [x] **1.2** Add throw constants to `src/config/constants.ts`.
- [x] **1.3** Add `throwItem` to `WorldAction` union in `src/types/actions.ts`.
- [x] **1.4** Add throw events to `src/types/events.ts`.

### Phase 2: Throw Execution

- [x] **2.1** Implement `throwItem()` handler in `src/systems/action-executor.ts` — item removal, landing resolution, position placement, damage on impact, potion effect application.
- [x] **2.2** Add "🎯 Throw" entry to `src/ui/inventory-menu-entries.ts` — wires into `enterTargetingMode()` with throw-specific config.
- [x] **2.3** Wire throw confirmation callback to `submitAction({ type: 'throwItem', ... })`.
- [x] **2.4** Add throw event handlers to combat log listener for proper message logging.

### Phase 2b: Bug Fixes

- [x] **2.5** Fix log ordering — emit `ItemThrown` before combat resolution so "Threw X" appears before "hits Y" in the log.
- [x] **2.6** Fix tooltip damage for weapons — include `weapon.damageBonus` in the total modifier, not just `strMod`.
- [x] **2.7** Hide `+0` modifier in tooltip — only show bonus suffix when non-zero.
- [x] **2.8** Fix potion log ordering — write "Threw X" directly via `ctx.log.add()` instead of queued EventBus so it appears before potion effects.
- [x] **2.9** Include weapon/item name in DamageTaken hit log — "hits X with Y for Z damage".

### Phase 3: Polish & Testing

- [x] **3.1** Integration testing — full throw flow (enter targeting → select tile → item moves → damage applied).
- [x] **3.2** Edge cases — throwing at self tile, throwing at walls, throwing last item, throwing equipped items (should require unequip first?), throwing when inventory is open.
- [x] **3.3** Tooltip polish — accuracy %, damage estimate, "Too far", "No line of sight" messages display correctly.
- [x] **3.4** Serialization — ensure targeting state is not persisted (transient UI mode). Verify thrown-item positions serialize correctly.
- [x] **3.5** Update docs — features.md, codebase.md with new throw mechanics.

## Throw Accuracy Formula Deep Dive

### Example Scenarios

**Average character** (DEX 10, STR 10 → mods = 0):

| Distance | Accuracy | Max Range |
|----------|----------|-----------|
| 1        | 85%      | 5         |
| 2        | 75%      | 5         |
| 3        | 65%      | 5         |
| 4        | 55%      | 5         |
| 5        | 45%      | 5         |

**High DEX (18, mod +4) / Low STR (8, mod -1)**:

| Distance | Accuracy | Max Range |
|----------|----------|-----------|
| 1        | 97%      | 4         |
| 2        | 87%      | 4         |
| 3        | 77%      | 4         |
| 4        | 67%      | 4         |

**High STR (18, mod +4) / Low DEX (6, mod -2)**:

| Distance | Accuracy | Max Range |
|----------|----------|-----------|
| 1        | 79%      | 9         |
| 3        | 59%      | 9         |
| 5        | 39%      | 9         |
| 7        | 19%      | 9         |
| 9        | 5% (min) | 9         |

These numbers can be tuned by adjusting the constants. The formula
naturally scales so that close targets are easy to hit regardless of DEX,
and far targets require high DEX.

## Edge Cases

- **Throwing at adjacent tile (distance 1)**: Always high accuracy. STR
  shortfall doesn't apply at distance 1.
- **Wall in trajectory**: LOS check fails → invalid target. Player sees
  red trajectory overlay.
- **Item lands on wall tile**: If DEX miss deflects onto a wall tile, pick
  another random neighbor that isn't blocked. If all neighbors are walls,
  item lands at the last walkable tile in the trajectory.
- **Throwing a potion at an enemy**: Enemy gets a standard dodge check.
  If the throw hits, the potion effect is applied to the enemy. If dodged,
  the potion misses entirely (no splash — the enemy swatted it away).
- **Throwing at own tile**: Invalid target (distance 0) — use "Drop" instead.
- **Multiple entities on target tile**: Hit the first blocking entity. If
  no blocker, item simply lands on the tile.
- **Throwing over entities**: Items fly over entities on intermediate tiles
  (only the final landing tile triggers hit resolution). Future improvement
  could add interception chances.

## Future Extensions

These are explicitly **out of scope** for this plan but the architecture
should not prevent them:

- **Item weight affecting range**: Heavier items reduce throw distance.
  Would modify `computeThrowRange()` to accept weight parameter.
- **Dedicated throwing weapons**: Items with a `throwable` tag and custom
  throw dice, e.g. javelins, throwing knives. Would check for a
  `ThrowableStats` component before falling back to `weaponStats`.
- **Curved miss trajectory**: Instead of random adjacent tile, the miss
  could deflect proportionally to distance, simulating a realistic curve.
- **Throwing equipped items**: Might allow throwing directly from equipment
  slots without unequipping first (e.g. throwing your shield).
- **Item breakage on impact**: Fragile items (glass vials) could shatter,
  applying area effects.

## Open Questions

- Should STR shortfall be a hard "falls short" or a probability that
  scales near the range limit? (Current design: probability near limit.)
- Should we allow throwing items that are currently equipped, or require
  unequipping first? (Leaning: require unequip for v1, allow direct throw
  as future improvement.)
- Should the throw trajectory show a preview of where the item might
  actually land (accounting for accuracy), or just show the ideal line?
  (Leaning: show ideal line + accuracy % in tooltip for v1.)
