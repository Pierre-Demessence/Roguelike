# Plan: Multi-Turn Auto-Pathing

## Summary

Click a distant tile and the player character auto-walks the full path over
multiple turns, consuming one move action per game turn. Auto-pathing
interrupts immediately when an enemy enters FOV, the path is blocked by a new
obstacle, the player takes damage, or the destination is reached.

This replaces the current click-to-move behavior which always moves a single
step toward the clicked tile (via `Math.sign(dx, dy)`). The single-step
fallback is preserved for adjacent tiles.

## Requirements (EARS)

- WHEN the player clicks a tile more than 1 step away, THE SYSTEM SHALL
  compute a path from the player's position to the target tile using A\*
  pathfinding.
- WHEN a valid path is found, THE SYSTEM SHALL queue it and begin consuming
  one step per turn automatically.
- WHILE auto-pathing is active, THE SYSTEM SHALL feed the next queued step as
  a `move` action each turn without waiting for user input.
- WHEN the player reaches the target tile, THE SYSTEM SHALL clear the path
  queue and return to manual input mode.
- WHEN an enemy entity becomes visible (enters FOV) during auto-pathing,
  THE SYSTEM SHALL cancel the path and return to manual input.
- WHEN the next step in the queued path is blocked (wall or blocking entity),
  THE SYSTEM SHALL cancel the path and return to manual input.
- WHEN the player takes damage during auto-pathing, THE SYSTEM SHALL cancel
  the path and return to manual input.
- WHEN the player presses any key or clicks a new tile during auto-pathing,
  THE SYSTEM SHALL cancel the current path (the new input takes priority).
- WHEN the player clicks an adjacent tile (1 step away), THE SYSTEM SHALL
  continue using the existing single-step move behavior (no path computation).
- WHILE auto-pathing is active, THE SYSTEM SHALL render the remaining path on
  the map as highlighted tiles so the player sees the planned route.
- THE SYSTEM SHALL NOT path through unexplored tiles (only tiles where
  `explored === true` are walkable for path computation).
- IF the clicked tile is a wall or unreachable position, THE SYSTEM SHALL
  show a brief log message and take no action.

## Design

### Architecture Overview

```
Click (main.tsx)
  │
  ├─ Adjacent tile? → existing single-step move (unchanged)
  │
  └─ Distant tile? → A* pathfind → queue path in Game
                                      │
                              ┌───────┴────────┐
                              │  Auto-Step Loop │
                              │  (tick-driven)  │
                              └───────┬────────┘
                                      │
                          ┌───────────┼───────────┐
                          ▼           ▼           ▼
                    Pop next step  Check FOV   Check damage
                    → submitAction  for new     → cancel if
                                    enemies     player hurt
```

### New Files

| File | Purpose |
|------|---------|
| `src/mechanics/pathfinding.ts` | A\* implementation operating on `GameMap` + `World` |
| `src/mechanics/pathfinding.test.ts` | Unit tests for A\* |
| `src/mechanics/auto-path.test.ts` | Unit tests for auto-path controller |

### Modified Files

| File | Change |
|------|--------|
| `src/game/game.ts` | Add `AutoPathController` instance; integrate auto-step loop into `submitAction` / turn cycle; subscribe to damage events for interruption |
| `src/main.tsx` | Replace `tileToAction()` with path-aware logic for distant clicks |
| `src/types/actions.ts` | Add `{ type: 'pathTo'; x: number; y: number }` action variant |
| `src/systems/player-action.ts` | Handle `pathTo` by delegating to `Game`'s path controller |
| `src/rendering/base-renderer.ts` | Add optional `pathOverlay` to render context |
| `src/rendering/ascii-renderer.ts` | Render path overlay tiles |
| `src/rendering/tile-renderer.ts` | Render path overlay tiles |
| `src/ui/store.ts` | Add `autoPathTarget` signal for UI awareness |

### A\* Pathfinding (`src/mechanics/pathfinding.ts`)

Standard A\* on the tile grid:

- **Neighbors**: 8-directional (cardinal + diagonal). Diagonal movement is
  always allowed as long as the target tile is walkable — no corner-cutting
  restriction (consistent with existing movement rules).
- **Cost**: uniform (1 per step — Chebyshev metric, diagonal = 1).
- **Heuristic**: Chebyshev distance (`max(|dx|, |dy|)`).
- **Walkability**: `!map.isBlocked(x, y)` AND `map.tiles[y][x].explored`.
  Entities are NOT considered blockers for pathing — only walls. This prevents
  an enemy moving out of the way from invalidating the whole path. Blocking
  entities are checked at step time, not plan time.
- **Returns**: `Position[]` (ordered waypoints excluding start, including
  target) or `null` if no path exists.
- **Max nodes**: cap at `MAP_WIDTH * MAP_HEIGHT` to prevent runaway on
  degenerate maps.

```ts
export function findPath(
  map: GameMap,
  from: Position,
  to: Position,
  maxCost?: number,
): Position[] | null;
```

### Auto-Path Controller (inside `Game`)

State managed directly on the `Game` class (no separate class needed for v1):

```ts
private autoPath: Position[] = [];      // remaining steps
private autoPathTarget: Position | null = null; // final destination (for overlay)
```

**Step loop** — after each `submitAction` completes (systems run), if
`autoPath.length > 0`:

1. **Check interrupts**:
   - Was damage taken this turn? (`DamageTaken` event listener sets a flag)
   - Did a new enemy enter FOV? (compare visible enemy set before/after FOV)
   - Is the player dead?
   - If any → cancel auto-path, return to manual.
2. **Peek next step**: `autoPath[0]`.
3. **Validate step**: is the tile still walkable and unblocked by an entity?
   - If blocked → cancel auto-path, log message.
4. **Execute step**: `this.pendingAction = { type: 'move', dx, dy }`,
   `this.runSystems()`.
5. **Pop step** from front.
6. **Repeat** from (1) until path empty.

The loop runs synchronously within a single event-loop tick, which means the
renderer redraws after each step. To keep the UI responsive, use
`requestAnimationFrame` between steps so each step renders visibly (creates
the "walking" animation effect).

### Input Interruption

- **Keyboard**: any `keydown` during auto-path → cancel path, process key
  normally.
- **Click**: any canvas click during auto-path → cancel path, process new
  click (may start a new auto-path).
- Cancellation simply sets `autoPath = []` and `autoPathTarget = null`.

### Path Overlay Rendering

While `autoPath.length > 0`, pass the path coordinates to the renderer.
Render each future step as a semi-transparent highlight (e.g., faint blue dot
or colored floor) so the player sees the planned route.

### Enemy Detection Interrupt

Before the auto-step loop, snapshot the set of visible enemy entity IDs.
After each turn's FOV recompute, diff the visible enemy set. If new enemies
appeared → cancel.

Implementation: query `world.query().with([Position, AI]).build()` for all AI
entities, filter to those on visible tiles (`map.tiles[y][x].visible`).
Compare sets between turns.

### Damage Interrupt

Listen to `DamageTaken` events where `entityId === playerId`. Set a boolean
flag `tookDamageThisTurn`. Reset the flag at the start of each auto-step.
If flag is set after systems run → cancel.

## Decisions

| Decision | Rationale |
|----------|-----------|
| A\* over simpler greedy pathfinding | Greedy chase (current AI) gets stuck in corridors and L-shaped rooms. A\* guarantees shortest path. |
| 8-directional movement for A\* | Click-to-move already supports diagonal (single-step `Math.sign(dx, dy)`). A\* should match — 8-dir with Chebyshev distance gives natural-looking paths. Diagonals are always valid (matching existing game movement rules). |
| A\* reusable for enemy AI | Enemy AI currently uses greedy chase (`chaseTarget` in `ai.ts`) which gets stuck in L-shaped corridors. The new A\* function can replace enemy pathfinding in a future task. |
| `requestAnimationFrame` stepping | Running all steps synchronously would flash instantly to the destination. rAF pacing lets the player see the character walking and cancel mid-path. |
| Don't block on unexplored tiles | Pathing through fog would reveal map layout indirectly. Only explored tiles are considered. |
| Entities not considered blockers during planning | Enemies and items move. If we plan around them, the path breaks as soon as they shift. Only check blocker at step time. |
| Path overlay via renderer | Keeps rendering logic centralized in the render pipeline instead of ad-hoc DOM overlays. |
| Cancel on enemy sight, damage, and input | Matches traditional roguelike auto-explore behavior (Brogue, DCSS). Safety-first — never auto-walk into danger. |
| No `pathTo` action type needed on reflection | The `Game` class handles pathing internally. `tileToAction` in main.tsx calls a new `requestAutoPath(x, y)` engine action instead of `submitAction`. Keeps the action union clean. |

## Tasks

- [x] **1. Implement A\* pathfinding** — Create `src/mechanics/pathfinding.ts`
  with `findPath()`. Write unit tests for basic paths, no-path, walls,
  explored-only restriction.
- [x] **2. Add auto-path state to Game** — Add `autoPath`, `autoPathTarget`
  fields. Add `requestAutoPath(x, y)` method that computes path and starts
  the step loop. Add `cancelAutoPath()` helper.
- [x] **3. Implement auto-step loop** — After each turn's systems run, if
  path remains, schedule next step via `requestAnimationFrame`. Include
  interrupt checks (damage, death, blocked).
- [x] **4. Implement enemy detection interrupt** — Before/after each auto-step,
  diff visible enemy set. Cancel on new enemy sighted.
- [x] **5. Implement damage interrupt** — Listen to `DamageTaken` events for
  player. Set flag, check after each step, cancel if set.
- [x] **6. Wire input interruption** — Keyboard and click during auto-path
  cancel the current path. Update `main.tsx` to call `requestAutoPath` for
  distant clicks vs. single-step `submitAction` for adjacent clicks.
- [x] **7. Add path overlay rendering** — Pass path coordinates to renderers.
  Render highlighted tiles for the planned route in both ASCII and tile
  renderers.
- [x] **8. Add `autoPathOverlay` signal to store** — Expose pathing state to
  UI for path overlay rendering.
- [x] **9. Add engine action for auto-path** — Extend `EngineActions` with
  `requestAutoPath(x: number, y: number)` and `cancelAutoPath()`.
- [x] **10. Update main.tsx click handler** — Distant clicks call
  `requestAutoPath`; adjacent clicks use existing `submitAction` with move.
- [x] **11. Handle edge cases** — Clicking walls / unreachable tiles shows log
  message. Clicking player tile still does `wait`. Descending stairs during
  auto-path cancels path. Position re-validation after move.
- [x] **12. Write integration tests** — Test full auto-path flow: path
  completion, enemy interrupt, damage interrupt, input interrupt, blocked
  step, wall click.
- [x] **13. Update IDEA-BOX.md** — Mark feature as ✅ done.
