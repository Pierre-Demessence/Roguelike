# Plan: Auto-Explore via BFS Frontier Selection

## Summary

Add an auto-explore mode that walks the player through the dungeon, revealing
all reachable tiles, until the map is fully explored or no more reachable
frontier exists. Reuses the existing auto-path stepping mechanism for interrupt
guarantees. A new `findExploreTarget()` function uses BFS from the player to
find the nearest reachable "frontier" tile, with direction-bias tie-breaking
for human-like movement.

## Requirements (EARS)

- WHEN the player presses `o` and no enemies are visible, THE SYSTEM SHALL
  begin auto-exploring the map one step at a time.
- WHEN the player presses `o` and enemies are visible, THE SYSTEM SHALL
  refuse and log "Cannot explore — enemies nearby."
- WHILE auto-exploring, THE SYSTEM SHALL repeatedly find the nearest reachable
  frontier tile (explored walkable tile adjacent to unexplored tile) via BFS
  and path to it using A\*.
- WHEN multiple frontier tiles are equidistant, THE SYSTEM SHALL prefer the
  one most aligned with the player's current movement direction (direction-bias
  tie-breaking) to produce natural corridor-following behavior.
- WHEN the current path segment is consumed, THE SYSTEM SHALL recompute the
  next frontier target and continue stepping.
- WHEN no reachable frontier tile exists, THE SYSTEM SHALL stop and log
  "Exploration complete."
- WHEN any auto-path interrupt condition occurs (enemy enters FOV, player
  takes damage, next tile blocked, player dies, user input, game state change),
  THE SYSTEM SHALL cancel auto-explore immediately.
- THE SYSTEM SHALL display the current path segment overlay (same blue
  highlight as auto-path) while auto-exploring.
- THE SYSTEM SHALL use the same 80 ms step delay as auto-path.

## Algorithm: BFS Frontier Selection

### Why BFS?

BFS expands outward uniformly from the player's position. In a dungeon with
corridors, this creates natural "channels":

- **Corridors**: the nearest frontier is always at the corridor's far end, so
  the player walks the whole corridor before BFS suggests backtracking.
- **Rooms**: BFS radiates outward, exploring the closest unexplored perimeter
  first, then spreading outward.
- **Dead ends**: BFS naturally deprioritizes distant dead ends until closer
  areas are fully explored.

All move costs are uniform (cost = 1), so BFS is equivalent to Dijkstra but
simpler.

### Direction-Bias Tie-Breaking

When multiple frontier tiles are at the same BFS distance, we break ties by
preferring the one most aligned with the player's **current movement
direction** (vector from player to the last explore target). This prevents
"flip-flopping" between equidistant corridors.

Implementation: compute the dot product of `(candidate - player)` with
`(lastDirX, lastDirY)` and pick the highest. If no previous direction exists,
any frontier tile works.

### Frontier Definition

A **frontier tile** is an explored, non-blocked tile that has at least one
unexplored in-bounds neighbor (in any of the 8 directions). Unexplored tiles
are always treated as potentially interesting regardless of their default type
(tiles default to `Wall` in the constructor but are corrected once explored).

### Stopping Conditions

- **All floor tiles explored**: `findExploreTarget()` returns `null` (no
  frontier tiles exist).
- **Unreachable frontier**: BFS cannot reach any frontier tile from the
  player's position (e.g., chasm or wall separates the player from unexplored
  areas). BFS naturally handles this — unreachable tiles are never visited.

### Future Auto-Loot Extension

The architecture supports a future auto-loot feature. The caller
(`continueAutoExplore()`) can check for reachable items on the ground
**before** calling `findExploreTarget()`, and path to the nearest item
instead. This requires no changes to the BFS algorithm itself.

## Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Target selection | BFS frontier | Uniform cost; natural corridor-following; minimal backtracking |
| Tie-breaking | Direction-bias (dot product) | Prevents flip-flopping; human-like commitment to one direction |
| Stepping mechanism | Reuse `runAutoPathStep` | Same interrupt guarantees; less code duplication |
| Path granularity | Re-path on segment exhaustion | Long paths go stale as FOV reveals new tiles; short segments adapt |
| Keybinding | `o` | Standard roguelike convention (DCSS uses `o`) |
| Step delay | 80 ms | Same as auto-path for consistency |
| Overlay | Same blue color as auto-path | Keep it simple; can differentiate later if needed |
| Auto-loot | Not implemented | Architecture supports it via priority-target injection |

## Design

### New File: `src/mechanics/explore-target.ts`

Pure function `findExploreTarget(map, fromX, fromY, lastDirX?, lastDirY?)`:

1. BFS queue starts at `(fromX, fromY)`.
2. Expand across explored, non-blocked, in-bounds tiles.
3. At each tile, check 8 neighbors for unexplored tiles.
4. First BFS distance level with any frontier tile wins.
5. Among equidistant frontier tiles, pick highest dot product with
   `(lastDirX, lastDirY)`.
6. Return that tile as `PathNode`, or `null` if no frontier reachable.

### Game State Additions (`src/game/game.ts`)

- `private autoExploring = false`
- `private lastExploreDirX = 0`
- `private lastExploreDirY = 0`

### New Methods

- `requestAutoExplore()`: entry guards → `findExploreTarget()` →
  `findPath()` → set `autoExploring = true` → start stepping
- `continueAutoExplore()`: called when path segment exhausted and
  `autoExploring` is true → recompute target → re-path → continue

### Modified Methods

- `runAutoPathStep()`: when `autoPath.length === 0`, check `autoExploring`.
  If true, call `continueAutoExplore()` instead of cancelling.
- `cancelAutoPath()`: also clear `autoExploring` and direction state.

### Input Integration

- `ActionType` union: add `{ type: 'autoExplore' }`
- `input.ts` KEY\_MAP: add `'o': { type: 'autoExplore' }`
- `handleInput()` or action processor: route `autoExplore` to
  `requestAutoExplore()`

## Tasks

- [ ] Create `src/mechanics/explore-target.ts` with `findExploreTarget()`
- [ ] Create `src/mechanics/explore-target.test.ts` with unit tests
- [ ] Add `autoExplore` to `ActionType` in `src/types/actions.ts`
- [ ] Add `'o'` keybinding in `src/ui/input.ts`
- [ ] Add `autoExploring` state + `requestAutoExplore()` + `continueAutoExplore()` to `Game`
- [ ] Modify `runAutoPathStep()` to continue exploring on segment exhaustion
- [ ] Modify `cancelAutoPath()` to clear explore state
- [ ] Handle `autoExplore` action in `Game.handleInput()` or action processing
- [ ] Add log messages ("Auto-exploring...", "Exploration complete.", refusal messages)
- [ ] Update `docs/technical/pathfinding.md` with Auto-Explore section
- [ ] Run tests, build, eslint
- [ ] Peer review

## Files

| File | Action |
|------|--------|
| `src/mechanics/explore-target.ts` | Create |
| `src/mechanics/explore-target.test.ts` | Create |
| `src/game/game.ts` | Modify |
| `src/types/actions.ts` | Modify |
| `src/ui/input.ts` | Modify |
| `src/map/game-map.ts` | Read-only (BFS uses tiles) |
| `src/ui/store.ts` | Read-only (reuse autoPathOverlay) |
| `docs/technical/pathfinding.md` | Update |
