# Plan: Generic Targeting System

## Summary

A signal-driven, configurable targeting system that lets the player select a
tile on the map for any targeted ability — throwing items, firing ranged
weapons, casting spells, summoning creatures, or dev-tool actions. The system
handles input interception, trajectory/AoE preview rendering, range/LOS
validation, and tooltip overrides. Each caller provides a `TargetingConfig`
describing the behavior; the targeting system is indifferent to what happens
after confirmation.

Paired with a set of **area-of-effect (AoE) shape functions** that compute
which tiles are affected given a target point and optional origin. Shapes
include single tile, radius, cone, line/beam, cross, and square, plus an
escape-hatch custom function for anything exotic.

## Requirements (EARS)

### Entering / Exiting Targeting Mode

| # | Requirement |
|---|-------------|
| T1 | WHEN any game system calls `enterTargetingMode(config)`, THE SYSTEM SHALL enter targeting mode with the provided configuration. |
| T2 | WHILE in targeting mode, THE SYSTEM SHALL block all normal input (movement, actions, panel toggles) except targeting-specific input. |
| T3 | WHEN the player presses Escape or right-clicks while in targeting mode, THE SYSTEM SHALL cancel targeting and call `config.onCancel()`. |
| T4 | WHEN the player left-clicks a valid target tile while in targeting mode, THE SYSTEM SHALL call `config.onConfirm(target, affectedTiles)` with the selected tile and the computed AoE tiles. |
| T5 | WHEN the player left-clicks an invalid target tile, THE SYSTEM SHALL remain in targeting mode and do nothing. |
| T6 | WHEN `cancelTargeting()` is called programmatically, THE SYSTEM SHALL exit targeting mode and call `config.onCancel()`. |

### Range & Line-of-Sight Validation

| # | Requirement |
|---|-------------|
| V1 | IF `config.maxRange` is set, THE SYSTEM SHALL treat any tile farther than `maxRange` from `config.origin` as invalid. |
| V2 | IF `config.minRange` is set, THE SYSTEM SHALL treat any tile closer than `minRange` to `config.origin` as invalid. |
| V3 | IF `config.requiresLOS` is true, THE SYSTEM SHALL verify line-of-sight from `config.origin` to the target using Bresenham ray and treat tiles without LOS as invalid. |
| V4 | IF `config.validate` is set, THE SYSTEM SHALL call it for additional per-mode validation and combine the result with range/LOS checks. |
| V5 | THE SYSTEM SHALL consider a target invalid if the tile is out of map bounds. |

### Visual Overlays

| # | Requirement |
|---|-------------|
| R1 | IF `config.showRangeOverlay` is true (or defaults to true when `maxRange` is set), THE SYSTEM SHALL render a semi-transparent overlay on all valid tiles within `maxRange` of `config.origin`. |
| R2 | IF `config.showTrajectory` is true (or defaults to true when `origin` is set), THE SYSTEM SHALL render the Bresenham line from `config.origin` to the hovered tile, colored to indicate validity (valid = green-ish, invalid = red-ish). |
| R3 | IF `config.showAoEPreview` is true (or defaults to true when `aoeShape` is set), THE SYSTEM SHALL highlight all tiles in the computed AoE area centered/oriented on the hovered tile. |
| R4 | WHILE hovering a valid tile, THE SYSTEM SHALL use a "valid" color palette for all overlays. |
| R5 | WHILE hovering an invalid tile, THE SYSTEM SHALL use an "invalid" color palette for all overlays. |

### Tooltip Override

| # | Requirement |
|---|-------------|
| P1 | WHILE in targeting mode, THE SYSTEM SHALL replace the standard MapTooltip content with targeting-specific information. |
| P2 | THE SYSTEM SHALL display `config.label` as the tooltip header (e.g. "Throw Dagger", "Cast Fireball"). |
| P3 | IF `config.tooltipInfo` is set, THE SYSTEM SHALL call it and display the returned lines below the header. |
| P4 | IF the hovered tile is invalid, THE SYSTEM SHALL display the invalidity reason from validation (e.g. "Too far", "No line of sight", "Blocked"). |

### Area-of-Effect Shapes

| # | Requirement |
|---|-------------|
| A1 | THE SYSTEM SHALL support a `single` AoE shape that affects only the target tile. |
| A2 | THE SYSTEM SHALL support a `radius` AoE shape that affects all tiles within a Euclidean distance from the target. |
| A3 | THE SYSTEM SHALL support a `cone` AoE shape that affects tiles in a cone from origin toward the target, parameterized by angle (degrees) and length (tiles). |
| A4 | THE SYSTEM SHALL support a `line` AoE shape that affects all tiles along the Bresenham line from origin through the target, optionally stopping at blocking tiles. |
| A5 | THE SYSTEM SHALL support a `cross` AoE shape that affects tiles in a `+` pattern centered on the target, parameterized by arm length. |
| A6 | THE SYSTEM SHALL support a `square` AoE shape that affects tiles in an NxN grid centered on the target. |
| A7 | THE SYSTEM SHALL support a `custom` AoE shape where the caller provides a `getTiles(target, origin?)` function. |
| A8 | ALL AoE shape computations SHALL be pure functions (no side effects) that return `Point[]` and can be independently unit-tested. |

### Bresenham Line Utility

| # | Requirement |
|---|-------------|
| B1 | THE SYSTEM SHALL provide a `bresenhamLine(x0, y0, x1, y1)` function returning all tiles along the integer line, inclusive of both endpoints. |
| B2 | THE SYSTEM SHALL provide a `hasLineOfSight(map, x0, y0, x1, y1)` function that returns false if any intermediate tile blocks sight. |

## Design

### Types (`src/types/targeting.ts`)

```
Point = { x: number; y: number }

AoEShape =
  | { type: 'single' }
  | { type: 'radius'; radius: number }
  | { type: 'cone'; angle: number; length: number }
  | { type: 'line'; maxLength?: number; stopAtBlocking?: boolean }
  | { type: 'cross'; arm: number }
  | { type: 'square'; size: number }
  | { type: 'custom'; getTiles: (target: Point, origin?: Point) => Point[] }

TargetValidity = {
  valid: boolean
  reason?: string
}

TargetingConfig = {
  mode: string
  label: string

  origin?: Point
  maxRange?: number
  minRange?: number
  requiresLOS?: boolean

  aoeShape?: AoEShape          // default: { type: 'single' }

  showTrajectory?: boolean     // default: true if origin is set
  showRangeOverlay?: boolean   // default: true if maxRange is set
  showAoEPreview?: boolean     // default: true if aoeShape is set

  validate?: (x: number, y: number) => TargetValidity
  onConfirm: (target: Point, affectedTiles: Point[]) => void
  onCancel: () => void
  tooltipInfo?: (x: number, y: number, distance?: number) => string[]
}
```

### Use-Case Mapping

Each use case instantiates a `TargetingConfig` with the appropriate options.
The targeting system doesn't know or care what the config is for.

**Throw Dagger (single tile, trajectory, range, LOS):**

```ts
{
  mode: 'throw',
  label: 'Throw Dagger',
  origin: playerPos,
  maxRange: computeThrowRange(strMod),
  minRange: 1,
  requiresLOS: true,
  aoeShape: { type: 'single' },
  showTrajectory: true,
  showRangeOverlay: true,
  tooltipInfo: (x, y, dist) => [
    `Accuracy: ${computeThrowAccuracy(dexMod, dist)}%`,
    `Damage: 1d4+${strMod}`,
  ],
  onConfirm: (target) => submitAction({
    type: 'throwItem', itemIndex, targetX: target.x, targetY: target.y,
  }),
  onCancel: () => {},
}
```

**Fireball (radius AoE, trajectory to center, preview blast):**

```ts
{
  mode: 'spell',
  label: 'Fireball',
  origin: playerPos,
  maxRange: 8,
  minRange: 2,
  requiresLOS: true,
  aoeShape: { type: 'radius', radius: 2 },
  showTrajectory: true,
  showAoEPreview: true,
  showRangeOverlay: true,
  tooltipInfo: (x, y) => ['3d6 fire damage', 'Radius 2 blast'],
  onConfirm: (target, affected) => submitAction({
    type: 'castSpell', spellId: 'fireball',
    targetX: target.x, targetY: target.y, affected,
  }),
  onCancel: () => {},
}
```

**Fire Breath (cone from player):**

```ts
{
  mode: 'spell',
  label: 'Fire Breath',
  origin: playerPos,
  aoeShape: { type: 'cone', angle: 60, length: 5 },
  showTrajectory: false,
  showRangeOverlay: false,
  showAoEPreview: true,
  tooltipInfo: () => ['2d6 fire damage', '60° cone, 5 tiles'],
  onConfirm: (target, affected) => submitAction({
    type: 'castSpell', spellId: 'fireBreath',
    targetX: target.x, targetY: target.y, affected,
  }),
  onCancel: () => {},
}
```

**Lightning Bolt (beam — line AoE, stops at walls):**

```ts
{
  mode: 'spell',
  label: 'Lightning Bolt',
  origin: playerPos,
  maxRange: 10,
  requiresLOS: true,
  aoeShape: { type: 'line', maxLength: 10, stopAtBlocking: true },
  showTrajectory: false,
  showAoEPreview: true,
  tooltipInfo: () => ['4d6 lightning damage', 'Hits everything in the line'],
  onConfirm: (target, affected) => submitAction({
    type: 'castSpell', spellId: 'lightning',
    targetX: target.x, targetY: target.y, affected,
  }),
  onCancel: () => {},
}
```

**Longbow (single target, trajectory, range):**

```ts
{
  mode: 'ranged',
  label: 'Fire Longbow',
  origin: playerPos,
  maxRange: 12,
  requiresLOS: true,
  aoeShape: { type: 'single' },
  showTrajectory: true,
  showRangeOverlay: true,
  tooltipInfo: (x, y, dist) => [`Range: ${dist}/${12}`],
  onConfirm: (target) => submitAction({
    type: 'rangedAttack', targetX: target.x, targetY: target.y,
  }),
  onCancel: () => {},
}
```

**Holy Cross (cross AoE centered on target):**

```ts
{
  mode: 'spell',
  label: 'Holy Cross',
  origin: playerPos,
  maxRange: 6,
  requiresLOS: true,
  aoeShape: { type: 'cross', arm: 2 },
  showAoEPreview: true,
  showRangeOverlay: true,
  onConfirm: (target, affected) => submitAction({
    type: 'castSpell', spellId: 'holyCross',
    targetX: target.x, targetY: target.y, affected,
  }),
  onCancel: () => {},
}
```

**Earthquake (3×3 square):**

```ts
{
  mode: 'spell',
  label: 'Earthquake',
  origin: playerPos,
  maxRange: 5,
  aoeShape: { type: 'square', size: 3 },
  showAoEPreview: true,
  showRangeOverlay: true,
  onConfirm: (target, affected) => submitAction({
    type: 'castSpell', spellId: 'earthquake',
    targetX: target.x, targetY: target.y, affected,
  }),
  onCancel: () => {},
}
```

**Dev Spawn (no constraints):**

```ts
{
  mode: 'dev-spawn',
  label: 'Spawn Goblin',
  validate: (x, y) => ({
    valid: !map.isBlocked(x, y),
    reason: 'Tile is blocked',
  }),
  onConfirm: (target) => spawnEntity('goblin', target.x, target.y),
  onCancel: () => {},
  tooltipInfo: () => ['Click to spawn'],
}
```

**Summon Skeleton (range, LOS, must target empty tile):**

```ts
{
  mode: 'summon',
  label: 'Summon Skeleton',
  origin: playerPos,
  maxRange: 4,
  requiresLOS: true,
  aoeShape: { type: 'single' },
  showRangeOverlay: true,
  showTrajectory: false,
  validate: (x, y) => ({
    valid: !map.isBlocked(x, y) && !world.getBlockingAt(x, y),
    reason: 'Tile must be empty and walkable',
  }),
  onConfirm: (target) => submitAction({
    type: 'summon', templateId: 'skeleton',
    targetX: target.x, targetY: target.y,
  }),
  onCancel: () => {},
}
```

### Signals (`src/ui/store.ts`)

```ts
targetingState: Signal<TargetingConfig | null>
targetingTrajectory: Signal<Point[]>
targetingAoETiles: Signal<Point[]>
```

- `targetingState` — non-null while targeting is active. Drives input
  interception, tooltip override, and overlay rendering.
- `targetingTrajectory` — Bresenham line from origin to current hover tile.
  Updated on every hover. Empty when trajectory is disabled.
- `targetingAoETiles` — computed AoE tiles for the current hover position.
  Updated on every hover. Empty when AoE preview is disabled.

### Targeting Controller (`src/ui/targeting.ts`)

Stateless functions that manage the signals:

**`enterTargetingMode(config: TargetingConfig): void`**

Sets `targetingState` to `config`. Clears trajectory and AoE signals.

**`cancelTargeting(): void`**

Reads `targetingState`, calls `config.onCancel()`, sets all three signals
to null/empty.

**`confirmTarget(x: number, y: number): void`**

1. Read config from `targetingState`.
2. Run full validation chain: bounds → range → LOS → custom `validate`.
3. If invalid, do nothing (remain in targeting mode).
4. Compute `affectedTiles` via AoE shape.
5. Call `config.onConfirm({ x, y }, affectedTiles)`.
6. Clear all targeting signals.

**`updateTargetingHover(x: number, y: number, map: GameMap): void`**

Called on every mouse move while targeting is active:

1. Compute distance from origin (if origin is set).
2. Compute Bresenham trajectory (if `showTrajectory`).
3. Compute AoE tiles via `computeAffectedTiles(aoeShape, {x,y}, origin)`.
4. Run validation chain to determine validity.
5. Update `targetingTrajectory` and `targetingAoETiles` signals.

### AoE Shape Resolver (`src/mechanics/aoe.ts`)

Pure functions, one per shape. All return `Point[]`. All accept map bounds to
filter out-of-bounds tiles.

**`computeAffectedTiles(shape: AoEShape, target: Point, origin?: Point, bounds?: Bounds): Point[]`**

Dispatcher function that delegates to the shape-specific function:

- **`singleTile(target)`** → `[target]`

- **`radiusTiles(center, radius, bounds)`** → iterate `(center.x ± radius,
  center.y ± radius)` square, keep tiles where Euclidean distance ≤ radius.

- **`coneTiles(origin, target, angle, length, bounds)`** → compute direction
  vector from origin to target, normalize. For each tile within `length`
  distance of origin, compute angle between tile vector and direction vector.
  Include tile if angle ≤ half the cone angle. Uses `Math.atan2` for angle
  computation.

- **`lineTiles(origin, target, maxLength?, stopAtBlocking?, map?)`** →
  Bresenham line from origin through target. If `maxLength` set, stop after
  that many tiles. If `stopAtBlocking` and `map`, stop at first
  `blocksSight` tile (include that tile, stop after).

- **`crossTiles(center, arm, bounds)`** → four arms extending from center
  in cardinal directions, each `arm` tiles long. Plus the center tile.

- **`squareTiles(center, size, bounds)`** → `(2*size+1) × (2*size+1)` grid
  if `size` is the half-width, or `size × size` grid if `size` is the full
  width. Prefer full-width semantic (e.g. `size: 3` = 3×3).

- **`customTiles(target, origin, fn)`** → call `fn(target, origin)`.

### Bresenham Line (`src/mechanics/line.ts`)

```ts
function bresenhamLine(x0: number, y0: number,
                       x1: number, y1: number): Point[]
```

Standard integer Bresenham. Returns all tiles from `(x0,y0)` to `(x1,y1)`
inclusive.

```ts
function hasLineOfSight(map: GameMap,
                        x0: number, y0: number,
                        x1: number, y1: number): boolean
```

Walks the Bresenham line. Returns `false` if any **intermediate** tile (not
origin, not destination) has `blocksSight === true`.

### Input Integration

**In the engine/input handler** (wherever key/mouse events are processed):

```
if (targetingState.peek() !== null) {
  // Mouse move  → updateTargetingHover(tileX, tileY, map)
  // Left click  → confirmTarget(tileX, tileY)
  // Right click → cancelTargeting()
  // Escape      → cancelTargeting()
  // All other keys → swallowed (no-op)
  return;   // block normal input processing
}
```

This is an early-return gate at the top of the input handler. The
rest of the input pipeline is untouched.

### Renderer Changes (`src/rendering/base-renderer.ts`)

Three new methods called from `render()`, after existing overlays:

**`renderTargetingRange(map, camX, camY)`**

- Skip if `targetingState` is null or `showRangeOverlay` is false.
- For each tile within `maxRange` of `origin` that is in-bounds and visible:
  - Fill with `rgba(255, 200, 50, 0.10)` (subtle amber).

**`renderTargetingTrajectory(map, camX, camY)`**

- Skip if `targetingTrajectory` is empty.
- For each tile in the trajectory:
  - Valid target → `rgba(80, 200, 120, 0.25)` (green).
  - Invalid target → `rgba(220, 60, 60, 0.25)` (red).

**`renderTargetingAoE(map, camX, camY)`**

- Skip if `targetingAoETiles` is empty.
- For each tile in the AoE set:
  - Valid → `rgba(80, 160, 255, 0.25)` (blue highlight).
  - Invalid → `rgba(220, 60, 60, 0.20)` (red tint).

Overlay render order: range → trajectory → AoE (AoE on top so it's most
visible).

### MapTooltip Override (`src/ui/components/MapTooltip.tsx`)

When `targetingState.value` is non-null:

1. Show `config.label` as header (e.g. "Throw Dagger").
2. If `config.tooltipInfo` exists, call it with `(x, y, distance)` and
   display returned strings as tooltip body lines.
3. If the tile is invalid (from validation), show invalidity reason in
   red/dimmed text (e.g. "Too far", "No line of sight", "Blocked").
4. Skip all standard tooltip content (tile label, entities on tile).

### Overlay Color Palette

| Overlay | Valid color | Invalid color |
|---------|------------|---------------|
| Range circle | `rgba(255, 200, 50, 0.10)` amber | N/A (only valid tiles shown) |
| Trajectory line | `rgba(80, 200, 120, 0.25)` green | `rgba(220, 60, 60, 0.25)` red |
| AoE preview | `rgba(80, 160, 255, 0.25)` blue | `rgba(220, 60, 60, 0.20)` red |

Colors are intentionally distinct from the existing auto-path overlay
(`rgba(80, 160, 255, 0.2)` blue) and hover highlight (white).

## Implementation Plan (checklist)

### Phase 1: Core Utilities

- [x] **1.1** Create `src/mechanics/line.ts` — `bresenhamLine()` and `hasLineOfSight()`.
- [x] **1.2** Write unit tests for `bresenhamLine()` — horizontal, vertical, diagonal, steep, and symmetry.
- [x] **1.3** Write unit tests for `hasLineOfSight()` — open line, wall in middle, wall at endpoints.
- [x] **1.4** Create `src/mechanics/aoe.ts` — `computeAffectedTiles()` dispatcher + all shape functions (`singleTile`, `radiusTiles`, `coneTiles`, `lineTiles`, `crossTiles`, `squareTiles`, custom).
- [x] **1.5** Write unit tests for each AoE shape function.

### Phase 2: Targeting Infrastructure

- [x] **2.1** Create `src/types/targeting.ts` — `TargetingConfig`, `AoEShape`, `TargetValidity`, `Point` types.
- [x] **2.2** Add targeting signals to `src/ui/store.ts` — `targetingState`, `targetingTrajectory`, `targetingAoETiles`.
- [x] **2.3** Create `src/ui/targeting.ts` — `enterTargetingMode()`, `cancelTargeting()`, `confirmTarget()`, `updateTargetingHover()`.
- [x] **2.4** Write unit tests for targeting validation chain — range, LOS, custom validate, combined.

### Phase 3: Input & Rendering Integration

- [x] **3.1** Integrate targeting gate into input handler — early return when targeting active, dispatch mouse/keyboard to targeting functions.
- [x] **3.2** Add `renderTargetingRange()` to `BaseRenderer`.
- [x] **3.3** Add `renderTargetingTrajectory()` to `BaseRenderer`.
- [x] **3.4** Add `renderTargetingAoE()` to `BaseRenderer`.
- [x] **3.5** Call new render methods from `render()` pipeline.
- [x] **3.6** Update `MapTooltip.tsx` — targeting mode tooltip override.

### Phase 4: Validation & Polish

- [x] **4.1** Integration test: enter targeting mode → hover tiles → verify overlays update → confirm → verify callback fires.
- [x] **4.2** Integration test: cancel via Escape and right-click.
- [x] **4.3** Verify targeting state is transient (not serialized in saves).
- [x] **4.4** Verify no input leaks through while targeting (movement, panel toggles, context menus all blocked).
- [x] **4.5** Update `docs/technical/features.md` and `docs/technical/codebase.md`.

## Edge Cases

- **Origin not set**: No trajectory rendered, no range overlay, distance is
  undefined in tooltip. This is the "dev spawn" case — just click any valid
  tile.
- **AoE extends beyond map bounds**: Shape functions clamp to map bounds.
  Out-of-bounds tiles are silently excluded from the returned list.
- **AoE includes walls**: Shape functions return all geometric tiles. It's
  up to the game logic (spell resolution, not the targeting system) to
  decide whether walls are affected or not. Preview includes them for
  clarity.
- **Cone direction when origin = target**: Edge case for cone shape. If
  cursor is on the origin tile, default to no AoE preview (or show all
  directions). `minRange: 1` prevents confirming on the origin itself.
- **Line shape with `stopAtBlocking`**: The wall tile itself IS included in
  the affected set (it gets hit), but the line stops after it. This lets
  beams visually terminate at walls.
- **Multiple overlays simultaneously**: Range, trajectory, and AoE can all
  render at once. Render order ensures AoE is on top (most important for
  the player to see).
- **Targeting while auto-pathing**: Entering targeting mode should cancel
  any active auto-path. Clear `autoPathOverlay` when entering targeting.

## Future Extensions (out of scope)

- **Keyboard tile selection**: Arrow keys to move a targeting cursor instead
  of mouse-only. Would add a `targetingCursor` signal and keyboard handling.
- **Animated projectiles**: Show an item/spell flying along the trajectory
  before resolving. Would be a post-confirm animation system.
- **AoE shape rotation**: Let the player rotate a cone or line shape with
  keys before confirming.
- **Multi-target selection**: Some abilities target multiple distinct tiles
  (e.g. "telekinesis swap two objects"). Would require a multi-step
  targeting flow.
- **Fog-of-war interaction**: Some spells might reveal tiles or work
  through fog. Would require per-mode fog handling flags.
- **Target entity vs tile**: Some abilities target a specific entity rather
  than a tile (e.g. "charm person"). Could add a `targetType: 'tile' | 'entity'`
  discriminant.
