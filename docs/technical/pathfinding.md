# Pathfinding & Auto-Pathing

## A\* Pathfinding

The A\* algorithm itself lives in
[`@pierre/ecs/modules/pathfinding`](https://github.com/Pierre-Demessence/Entity-Cornponent-System-Engine/blob/main/src/modules/pathfinding/README.md)
(grid-agnostic, pure function — no `GameMap` coupling, no ECS touch
points). The roguelike consumes it via a thin adapter in
[src/mechanics/map-pathfinding.ts](../../src/mechanics/map-pathfinding.ts):

```typescript
import type { PathNode } from '@/mechanics/map-pathfinding';

function findMapPath(
  map: GameMap,
  from: PathNode,
  to: PathNode,
  options?: {
    requireExplored?: boolean; // fog-of-war gate, default false
    maxCost?: number;          // default map.width × map.height × 3
  },
): PathNode[] | null
```

Returns an ordered array of waypoints **excluding** the start tile and
**including** the target, or `null` if unreachable.

### Consumers

| Consumer | `requireExplored` | Why |
|----------|-------------------|-----|
| `Game.requestAutoPath` (click-to-move) | `true` | Player can only route through revealed tiles |
| `basicAI` chase (monsters) | `false` | Monsters are omniscient about the map they inhabit |

### Key Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Connectivity | 8-directional (engine default) | Cardinal + diagonal movement matches combat resolution |
| Cost | `2` cardinal / `3` diagonal (engine default) | Prevents diagonal zigzag on straight corridors |
| Heuristic | Weighted Chebyshev (engine default) | Admissible for the cost above |
| Fog-of-war | Adapter-level `requireExplored` flag | Engine module stays generic; only the roguelike cares about exploration |
| Entity collisions | Ignored at plan time | Path re-validates per step at runtime |

### Constraints

- Walls and out-of-bounds tiles are rejected; blocked tiles (`map.isBlocked`)
  are skipped.
- The target tile itself must be in-bounds, non-blocked, and (for
  `requireExplored: true`) explored.
- Weighted costs only choose a better route shape. Each executed step
  still consumes exactly one game turn.

### Monster chase behavior

`basicAI` calls `findMapPath` every tick the monster has a target.
Re-planning per turn keeps the code simple and handles player movement
naturally (stale path is discarded). When no path exists (e.g. an ally
is blocking the only corridor), the AI falls back to greedy directional
stepping so behavior degrades gracefully.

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
| `requestAutoPath(tx, ty)` | Compute path via `findMapPath` (with `requireExplored: true`), store it, start stepping. Returns `false` if no path exists, the game isn't in the playing state, or there's no active entity. |
| `cancelAutoPath()` | Clear remaining path, cancel pending timeout, reset overlay signal. |
| `runAutoPathStep()` | Execute one step: validate, move, check interrupts, schedule next. |
| `scheduleAutoPathStep()` | `setTimeout(runAutoPathStep, AUTO_PATH_STEP_DELAY_MS)` |

### Interrupt Conditions

Auto-pathing halts immediately when **any** of these occur:

| Condition | Detection Point |
|-----------|-----------------|
| Any enemy visible after a step | `getVisibleEnemyIds().size > 0` after each step |
| Player takes damage | `DamageTaken` event listener calls `cancelAutoPath()` |
| Next tile is blocked | Wall appeared, or entity now blocking the tile |
| Player dies | `world.dead.has(playerId)` check after systems run |
| Player didn't arrive | Post-step position ≠ expected (e.g. bump attack consumed the turn) |
| User input | Any keyboard input cancels via `handleInput()` |
| Game state change | Descend / quit / load all cancel the path |

### Near-enemy behaviour

When the player clicks a far tile while an enemy is already visible,
`requestAutoPath` plans the path normally and `runAutoPathStep`
executes exactly one step — the post-step interrupt check sees the
still-visible enemy and cancels. This gives a predictable "one step
toward the click, then stop" behaviour without the click handler
needing a separate fallback path.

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
| Distant (Chebyshev > 1) | `requestAutoPath`; when an enemy is visible the path runs exactly one step then cancels. Falls back to a naive single step only when no path exists. |
