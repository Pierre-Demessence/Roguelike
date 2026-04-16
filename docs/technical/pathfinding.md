# Pathfinding & Auto-Pathing

## A\* Pathfinding (`src/mechanics/pathfinding.ts`)

Grid-based A\* operating on the tile map with 8-directional movement
(cardinal + diagonal). Internal pathfinding cost is weighted to avoid
zigzagging on straight corridors: cardinal moves cost 2, diagonal moves cost 3.

### API

```typescript
interface PathNode { x: number; y: number }

function findPath(
  map: GameMap,
  fromX: number, fromY: number,
  toX: number,   toY: number,
  maxCost?: number,            // default: map.width × map.height
): PathNode[] | null
```

Returns an ordered array of waypoints **excluding** the start tile and
**including** the target, or `null` if unreachable.

The default `maxCost` is intentionally permissive: `map.width * map.height * 3`.
That is high enough to avoid clipping valid routes on normal maps while still
providing a hard upper bound for degenerate searches.

### Key Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Heuristic | Weighted diagonal distance | Admissible for 8-dir weighted-cost grids |
| Walkability | Explored, non-blocked tiles only | Prevents planning through fog of war |
| Entity collisions | Ignored at plan time | Path re-validates per step at runtime |
| Open list | Unsorted array, linear scan | Sufficient for 80×60 maps; avoids a binary-heap dependency |
| Node key encoding | `y * 10000 + x` | Fast integer key; assertion guards against maps ≥ 10 000 wide |

### Constraints

- Only tiles the player has **explored** are walkable — unexplored tiles
  are treated as walls even if they are actually floor.
- Walls and out-of-bounds tiles are rejected; blocked tiles (`map.isBlocked`)
  are skipped.
- The target tile itself must be in-bounds, non-blocked, and explored.
- Weighted costs are only used to choose a better route shape. Each executed
  step still consumes exactly one game turn.

### Reuse for Enemy AI

The algorithm is game-agnostic (takes any `GameMap`); enemy AI can call
`findPath` directly when smarter chase behaviour is needed.

---

## Auto-Path Controller (`src/game/game.ts`)

When the player clicks a **distant** tile (Manhattan distance > 1), the
engine delegates to the auto-path controller, which walks the computed
path one step per turn with an animated delay.

### State

| Field | Type | Purpose |
|-------|------|---------|
| `autoPath` | `PathNode[]` | Remaining waypoints |
| `autoPathRafId` | `number` | `setTimeout` handle for the next step |

### Constants

| Name | Value | Purpose |
|------|-------|---------|
| `AUTO_PATH_STEP_DELAY_MS` | `80` | Milliseconds between steps for readable animation |

### Methods

| Method | Description |
|--------|-------------|
| `requestAutoPath(tx, ty)` | Compute path via `findPath`, store it, start stepping. Returns `false` if refused (enemies visible, no path, dead). |
| `cancelAutoPath()` | Clear remaining path, cancel pending timeout, reset overlay signal. |
| `runAutoPathStep()` | Execute one step: validate, move, check interrupts, schedule next. |
| `scheduleAutoPathStep()` | `setTimeout(runAutoPathStep, AUTO_PATH_STEP_DELAY_MS)` |

### Interrupt Conditions

Auto-pathing halts immediately when **any** of these occur:

| Condition | Detection Point |
|-----------|-----------------|
| New enemy enters FOV | Compare `getVisibleEnemyIds()` before vs after each step |
| Player takes damage | `DamageTaken` event listener calls `cancelAutoPath()` |
| Next tile is blocked | Wall appeared, or entity now blocking the tile |
| Player dies | `world.dead.has(playerId)` check after systems run |
| Player didn't arrive | Post-step position ≠ expected (e.g. bump attack consumed the turn) |
| User input | Any keyboard input cancels via `handleInput()` |
| Game state change | Descend / quit / load all cancel the path |

### Entry Guard

`requestAutoPath` **refuses to start** if enemies are already visible in
the player's FOV. The click handler falls back to a single adjacent step.

### Path Overlay

Remaining waypoints are pushed to `autoPathOverlay` (Preact signal in
`src/ui/store.ts`). `BaseRenderer.renderPathOverlay()` draws a
semi-transparent blue highlight (`rgba(80, 160, 255, 0.2)`) over each
tile in the path. The overlay clears when the path completes or is cancelled.

---

## Click-to-Move Integration (`src/main.tsx`)

| Click Distance | Behaviour |
|----------------|-----------|
| Same tile | Wait action |
| Adjacent (Chebyshev ≤ 1) | Single move/attack step |
| Distant (Chebyshev > 1) | `requestAutoPath`; falls back to single step if refused |
