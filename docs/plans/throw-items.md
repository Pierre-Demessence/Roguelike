# Throw Items — Targeted Ranged Item Throwing

## Summary

Add the ability to throw inventory items at a target tile via the inventory
context menu. Introduces a **generic targeting system** reusable for future
ranged combat, spells, and abilities. Throwing accuracy depends on DEX
(scaled by distance), throw range depends on STR, and thrown items that hit
enemies deal STR-based damage with standard dodge resolution.

## Requirements (EARS)

### Targeting Mode (generic — reusable)

| # | Requirement |
|---|-------------|
| T1 | WHEN the player activates a targeted ability, THE SYSTEM SHALL enter a targeting mode that highlights valid target tiles and shows a trajectory overlay. |
| T2 | WHILE in targeting mode, THE SYSTEM SHALL render a range overlay around the player showing all tiles within maximum range. |
| T3 | WHILE in targeting mode and the player hovers a tile, THE SYSTEM SHALL render a trajectory line from the player to the hovered tile using Bresenham line-of-sight. |
| T4 | WHILE in targeting mode and the hovered tile is visible to the player, THE SYSTEM SHALL highlight the trajectory in a "valid" color (e.g. light blue). |
| T5 | WHILE in targeting mode and the hovered tile is NOT visible to the player, THE SYSTEM SHALL highlight the trajectory in a "blocked/invalid" color (e.g. red). |
| T6 | WHILE in targeting mode, THE SYSTEM SHALL replace the MapTooltip content with targeting-specific information (e.g. "Throw here", accuracy %, estimated damage) instead of standard tile info. |
| T7 | WHEN the player right-clicks or presses Escape while in targeting mode, THE SYSTEM SHALL cancel targeting and return to normal play. |
| T8 | WHEN the player left-clicks a valid target tile while in targeting mode, THE SYSTEM SHALL execute the targeted action and consume a turn. |
| T9 | WHEN the player left-clicks an invalid target tile (out of range, no LOS), THE SYSTEM SHALL do nothing and remain in targeting mode. |
| T10 | WHILE in targeting mode, THE SYSTEM SHALL block normal movement and action input. |

### Throw Action (specific)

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

### Trajectory & Line of Sight

| # | Requirement |
|---|-------------|
| L1 | THE SYSTEM SHALL use Bresenham's line algorithm to compute the trajectory from thrower to target tile. |
| L2 | THE SYSTEM SHALL check that every tile along the trajectory is within the player's current FOV (visible). |
| L3 | IF any tile along the trajectory blocks sight, THE SYSTEM SHALL treat the target as invalid (no LOS). |

## Current Architecture (what changes)

```
Today:
  Inventory context menu → Use / Equip / Examine / Drop
  No targeting mode exists
  No ranged mechanics exist
  No Bresenham/raycast utility exists

After:
  Inventory context menu → Use / Equip / Examine / Throw / Drop
  Generic targeting system (signal-driven mode in store)
  Targeting overlay in renderer
  Throw action handler in action-executor
  Bresenham line utility in src/mechanics/
  Throw mechanics (range, accuracy, damage) in src/mechanics/
```

## Design

### Generic Targeting System (`src/ui/targeting.ts`)

A signal-driven targeting mode that can be parameterized for any future
targeted ability (throw, spell, ranged attack).

```
TargetingConfig = {
  mode: 'throw' | 'spell' | 'ranged'    // extensible discriminant
  label: string                          // tooltip label, e.g. "Throw Dagger"
  maxRange: number                       // max tiles from origin
  requiresLOS: boolean                   // must have line-of-sight?
  originX: number                        // typically player position
  originY: number
  validate?: (x, y) => TargetValidity   // custom per-mode validation
  onConfirm: (x, y) => void             // callback when target confirmed
  onCancel: () => void                   // callback when cancelled
  tooltipInfo?: (x, y, dist) => string[]  // extra tooltip lines
}

TargetValidity = {
  valid: boolean
  reason?: string      // e.g. "Too far", "No line of sight"
}
```

**Signals** (added to `src/ui/store.ts`):

- `targetingState: Signal<TargetingConfig | null>` — non-null while targeting.
- `targetingTrajectory: Signal<{ x: number; y: number }[]>` — current
  Bresenham line from origin to hovered tile.

**Input integration** (`src/ui/input.ts` / engine):

- When `targetingState` is non-null, intercept all input:
  - Mouse hover → update trajectory + tooltip
  - Left-click → validate + confirm or reject
  - Right-click / Escape → cancel
  - Arrow keys / WASD → blocked (no movement)

### Bresenham Line Utility (`src/mechanics/line.ts`)

```
bresenhamLine(x0, y0, x1, y1): { x: number; y: number }[]
```

Returns all tiles along the line from `(x0, y0)` to `(x1, y1)`, inclusive of
both endpoints. Standard integer Bresenham suitable for grid-based LOS and
trajectory rendering.

```
hasLineOfSight(map: GameMap, x0, y0, x1, y1): boolean
```

Walks the Bresenham line; returns `false` if any intermediate tile
`blocksSight`. Excludes the origin and destination tiles from the check
(you can see into a wall tile, but not through it).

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

### Renderer Changes (`src/rendering/base-renderer.ts`)

Add two new overlay methods called from `render()` when targeting:

**`renderTargetingRange(map, camX, camY)`**

- Read `targetingState` signal.
- Draw semi-transparent circle overlay for all tiles within `maxRange`
  that are visible and in-bounds.
- Suggested color: `rgba(255, 200, 50, 0.12)` (amber tint).

**`renderTargetingTrajectory(map, camX, camY)`**

- Read `targetingTrajectory` signal.
- Draw each tile in the trajectory with color based on validity:
  - Valid: `rgba(80, 200, 120, 0.3)` (green)
  - Invalid (no LOS / out of range): `rgba(220, 60, 60, 0.3)` (red)

### MapTooltip Changes (`src/ui/components/MapTooltip.tsx`)

- When `targetingState` is non-null, render targeting tooltip instead of
  standard tile info.
- Show: targeting label ("Throw Dagger"), accuracy %, estimated damage range,
  "Too far" / "No line of sight" warnings.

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
ItemThrown      { throwerId, itemId, targetX, targetY, landingX, landingY }
ThrowHit        { throwerId, itemId, targetId, damage }
ThrowMiss       { throwerId, itemId, targetX, targetY }
```

## Implementation Plan (checklist)

### Phase 1: Foundation — Generic Targeting System

- [ ] **1.1** Create `src/mechanics/line.ts` — `bresenhamLine()` and `hasLineOfSight()` with unit tests.
- [ ] **1.2** Create targeting types — `TargetingConfig`, `TargetValidity` in `src/types/targeting.ts`.
- [ ] **1.3** Add targeting signals to `src/ui/store.ts` — `targetingState`, `targetingTrajectory`.
- [ ] **1.4** Create `src/ui/targeting.ts` — `enterTargetingMode()`, `cancelTargeting()`, `confirmTarget()` functions that manage the signals.
- [ ] **1.5** Integrate targeting into input handling — intercept mouse/keyboard when targeting is active. Right-click and Escape cancel. Left-click validates and confirms. Block movement keys.
- [ ] **1.6** Update `MapTooltip.tsx` — when targeting, show targeting-specific tooltip content instead of standard tile info.
- [ ] **1.7** Add renderer overlays — `renderTargetingRange()` and `renderTargetingTrajectory()` in `base-renderer.ts`, called from `render()` when `targetingState` is non-null.

### Phase 2: Throw Mechanics

- [ ] **2.1** Create `src/mechanics/throw.ts` — `computeThrowRange()`, `computeThrowAccuracy()`, `resolveThrowLanding()` with unit tests.
- [ ] **2.2** Add throw constants to `src/config/constants.ts`.
- [ ] **2.3** Add `throwItem` to `WorldAction` union in `src/types/actions.ts`.
- [ ] **2.4** Add throw events to `src/types/events.ts`.

### Phase 3: Throw Execution

- [ ] **3.1** Implement `throwItem()` handler in `src/systems/action-executor.ts` — item removal, landing resolution, position placement, damage on impact, potion effect application.
- [ ] **3.2** Add "🎯 Throw" entry to `src/ui/inventory-menu-entries.ts` — wires into `enterTargetingMode()` with throw-specific config.
- [ ] **3.3** Wire throw confirmation callback to `submitAction({ type: 'throwItem', ... })`.
- [ ] **3.4** Add throw event handlers to combat log listener for proper message logging.

### Phase 4: Polish & Testing

- [ ] **4.1** Integration testing — full throw flow (enter targeting → select tile → item moves → damage applied).
- [ ] **4.2** Edge cases — throwing at self tile, throwing at walls, throwing last item, throwing equipped items (should require unequip first?), throwing when inventory is open.
- [ ] **4.3** Tooltip polish — accuracy %, damage estimate, "Too far", "No line of sight" messages display correctly.
- [ ] **4.4** Serialization — ensure targeting state is not persisted (transient UI mode). Verify thrown-item positions serialize correctly.
- [ ] **4.5** Update docs — features.md, codebase.md with new mechanics/targeting system.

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
- **Ranged combat**: Bows/crossbows would reuse the targeting system with
  different config (ammo consumption, weapon-specific range/accuracy).
- **Spell targeting**: Fireball, lightning bolt, etc. — same targeting
  system with `mode: 'spell'`, area-of-effect overlay, different validation.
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
