# Auto-explore (E1–E5)

Status: E1–E5 done; finished, waiting for the user's review.

## Goal

Pressing `o` walks the player through the floor until everything reachable is seen, picking up loot that keeps them unburdened and stopping for anything that needs a decision: an enemy in view, damage, a keypress. It removes the corridor-walking tedium from a 30-minute M1 run.

## Choices

Answered before approval; a run does not reopen them.

- **Items:** explore walks to each ground item and picks it up when it fits without making the player burdened: carried weight plus the item's weight stays at or under carry capacity (`src/mechanics/weight.ts`; 5 left takes a 4, not a 6). Gold weighs nothing and is always taken. An item that does not fit is not walked to: explore logs it once ("You leave the X: too heavy.") the first time it sees it, and keeps exploring.
- **Dropped and thrown items:** an item the player drops is never auto-picked (otherwise dropping to shed weight would be undone); a thrown item lying on the floor is picked back up like any other item.
- **End:** when no reachable unexplored area is left, explore stops with "Nothing left to explore." It does not walk to the stairs (backlog line added in E4).
- **Refactor:** auto-path and explore move out of `Game` into an `AutoPathController` (`src/game/auto-path-controller.ts`). Only that part of the `[pull: auto-explore]` backlog split is done here; the rest of the line stays in the backlog without the tag.
- **Trigger:** `o` key only, plus a README controls row. No HUD button.
- **Tests:** `src/game/game.test.ts` starts its new game with a fixed `seed`, which also fixes the flaky "no reachable tile for an auto-path" backlog entry.
- **Hazards:** explore never routes through a tile whose `TileDef.onEnter` is a damage effect (lava, placed by the volcanic theme); click-to-move is unchanged. Closed doors are impassable and no generator places them today, so explore treats them as walls.
- **Backlog edits** keep the project's existing line format (no `B<n>` IDs, `docs/backlog.md` header); adding IDs is not part of this plan.
- **Not persisted:** explore state (visited items, unreachable targets) lives in memory and resets on a floor change or a load; after a load, explore may stop once more on an item already seen.

## Acceptance criteria

1. WHEN the player presses `o` while playing with no enemy in view, explore starts and takes one step every 80 ms with the blue path overlay. Check: `game.test.ts` with fake timers.
2. WHEN an enemy is in view, `o` takes no turn and logs "Cannot explore: an enemy is in view." Check: `game.test.ts`.
3. WHILE exploring, every auto-path interrupt (blocked next tile, death, displacement, enemy in view, damage taken, keypress, descend, quit, load, dev floor jump) stops explore and clears the overlay; the next segment never starts after one. Check: `game.test.ts` covers enemy in view, damage and keypress; the rest share `cancel()`.
4. WHEN no reachable frontier and no reachable item to pick up is left, explore stops and logs "Nothing left to explore."; WHEN `o` is pressed in that state, it logs the same and takes no turn. Check: unit test on a closed map; `game.test.ts` on a fully revealed floor.
5. WHEN a seen ground item that fits (criterion in Choices) or gold is reachable through explored tiles, explore walks to it before any frontier, picks it up (one pickup turn per item, the usual "picked up" log) and continues exploring. Check: unit test for target choice; `game.test.ts` for walk, pickup and continue.
6. WHEN a seen item would make the player burdened, explore does not walk to it, logs "You leave the X: too heavy." once, and continues; WHEN the player drops an item, explore never picks it back up. Check: `game.test.ts` (an item heavier than the remaining capacity; a drop then `o`).
7. The search never routes through an unexplored, impassable or damaging tile, and returns null when every frontier is cut off (wall, chasm, lava). Check: unit tests.
8. Explore always terminates: a frontier target that is reached and is still a frontier is dropped for the rest of the floor, and an item whose pickup fails is ignored for the rest of the floor. Check: unit test with a Vision that never reveals the neighbour; `game.test.ts` or controller test for the failed pickup.
9. Click-to-move behaves as before (one step then stop when an enemy is visible, "No path to that tile.", overlay). Check: the E1 tests pass unchanged after E2.
10. Lint, `tsc` and the full test suite pass with no new warnings.

## Design

- **Search** (`src/mechanics/explore-target.ts`, pure): one Dijkstra pass from the player over in-bounds, passable, explored, non-damaging tiles, with the same 2 cardinal / 3 diagonal costs as the engine's `findPath`, so "nearest" matches how routes are walked. A bucket queue (costs are small integers), no `queue.shift()`. A frontier tile is such a tile with an in-bounds 8-neighbour that `isCellExplored` reports unexplored (exploration is on the player's `Vision`, not on `GameMap`). Ties at equal cost go to the candidate with the highest dot product with the last travel direction, then the lowest `y`, then `x`, so results are deterministic. Inputs: map, Vision, start, last direction, item positions to visit, skip set. Output: `{ target, path, kind: 'item' | 'frontier' } | null`, the path taken from the search's own parent links (excludes the start, includes the target, like `findMapPath`). Items win over frontiers regardless of distance.
- **Controller** (`src/game/auto-path-controller.ts`): owns `autoPath`, the step timer, `AUTO_PATH_STEP_DELAY_MS` and the overlay signal, plus the explore state (`exploring`, last direction, seen item ids, ignored item ids, skipped frontier tiles; all reset on a floor change). It reaches the game through a small host interface (state, world, map, player id, `runTurn`, `maybeAutoSave`, log, `requestRender`, visible-enemy check), not the `Game` class. `cancel()` clears explore state even when the path is already empty (today's `cancelAutoPath` returns early in that case, `src/game/game.ts:248`). The `DamageTaken` listener cancels when the controller is active, not only when `autoPath.length > 0` (`src/game/game.ts:193`).
- **Explore loop:** `startExplore()` checks state and visible enemies, then plans. After each successful step it re-plans when the target is reached or, for a frontier target, is no longer a frontier (the step's FOV revealed it); otherwise it keeps the path, so it never oscillates between near-equal targets.
- **Items:** before each plan, ground items (`itemInfos` with a position and not dead, `goldDrops`) on currently visible tiles join the seen set. Item targets passed to the search are seen, not ignored, still on the ground, and fit now: `getTotalWeight + getItemWeight <= getCarryCapacity` (`src/mechanics/weight.ts`), re-checked at every plan because pickups change the load. A seen item that does not fit is ignored and logged "You leave the X: too heavy." once. On an item tile, explore submits one `{ type: 'pickup', targetId }` turn per fitting item and gold (gold first), checking the step interrupts (death, enemy in view) after each; an item still on the ground after its pickup turn is ignored. Drops: `dropItem` emits a new `ItemDropped` event (`src/types/events.ts`, `src/systems/action-executor.ts`) and the controller ignores that item. Thrown items emit `ItemThrown` only and stay pickable.
- **Input:** `o` is handled in `Game.handleInput` next to `f`, after the existing `cancelAutoPath`, not added to `ActionType`: `ActionType` feeds the turn pipeline and `KEY_MAP` (`src/ui/input.ts`) holds world actions only. `o` is free (`src/ui/panel-keys.ts` uses `c e i l m b`).

## Checklist

- [x] **E1 Pin auto-path behaviour with tests.** In `src/game/game.test.ts`: pass a fixed `seed` to `onNewGame` in `beforeEach`; add tests with `vi.useFakeTimers()` for a click path that walks to the end and clears the overlay, cancel on keypress, cancel on player damage, one step then stop when an enemy is visible, "No path to that tile.". Delete the flaky-test backlog line; narrow the "auto-path orchestration not covered" line. Check: `npx vitest run src/game/game.test.ts` five times, all green.
  Visible after: nothing: tests only.
  Needs you: nothing
- [x] **E2 Extract `AutoPathController`.** Move auto-path state and `requestAutoPath`, `runAutoPathStep`, `scheduleAutoPathStep`, `cancelAutoPath` from `Game` into `src/game/auto-path-controller.ts` behind the host interface above; `Game` keeps thin delegates for `getActions()` and the existing cancel sites. Behaviour-preserving: E1 tests pass unchanged. Update `docs/technical/auto-path.md` (Controller table) and the backlog `Game` split line (drop the controller and the `[pull: auto-explore]` tag). Check: E1 tests, lint, `tsc`.
  Visible after: nothing: same behaviour, code moved.
  Needs you: nothing
- [x] **E3 Explore search.** `src/mechanics/explore-target.ts` and `explore-target.test.ts` per Design, with `GameMap` and `makeVision` fixtures: corridor goes to its far end, nearest frontier wins, tie-break follows direction and is deterministic, unexplored and damaging tiles never routed, cut-off frontier gives null, skip set honoured, item beats a nearer frontier, path shape matches `findMapPath`. Check: the new tests.
  Visible after: nothing: not wired to a key yet.
  Needs you: nothing
  Decided during the run: in `findExploreTarget` the direction tie-break uses the first path step (not the start-to-target vector), the start tile is never a frontier candidate (standing on it reveals nothing more, so the skip set is only needed for reached targets) but may be an item target (empty path), and `skipFrontiers` holds `visionIndex` numbers. Alternative: vector-based tie-break, start allowed as a frontier. Change in `src/mechanics/explore-target.ts` (`pick`, the `idx !== startIdx` test); no later item builds on it before E4.
- [x] **E4 Explore mode on `o`.** Controller explore loop and `o` in `handleInput`, messages of criteria 2 and 4, frontier-only (items come in E5). `game.test.ts` (fixed seed, fake timers, dev "reveal map" or a hand-set Vision where needed): starts and moves, refusal with an enemy in view, stops on keypress and damage, completion message. Docs: an "Auto-explore" section in `docs/technical/auto-path.md`, README feature line and controls row. Backlog: add "Travel to the down stairs once explored". Check: tests, lint, `tsc`, build.
  Visible after: `o` explores the floor with the blue path and stops on enemies, damage, keypress and when done.
  Needs you: nothing
  Decided during the run: `Game.dispose` now removes its window `keydown` listener (it was an anonymous arrow, never removed), and the matching backlog line is deleted. Why: a disposed `Game` from an earlier test kept receiving `o` and drove the shared `autoPathOverlay` signal, making the explore tests order-dependent. Alternative: a test-only guard in `game.test.ts`. Change in `src/game/game.ts` (`handleKeyDown`, `dispose`). Also: `cancel()` now clears the overlay whenever it is non-empty, not only when a path remains, because an explore walk empties its path before it re-plans or stops; and the skip set lives across cancels and is keyed to the map object, so pressing `o` again on the same floor does not revisit dead-end frontiers.
- [x] **E5 Auto-loot while exploring.** Items per Design: seen set, fit check, pickup turns, "too heavy" log, `ItemDropped` event and drop ignore, failed-pickup ignore. Tests: `explore-target.test.ts` (item beats frontier, already covered in E3, extend if needed), `game.test.ts` with a fixed seed and items placed next to the player (an item that fits is picked up and explore continues; a heavier one is left with one log line; a dropped item is not picked back up; gold is taken), and an `action-executor` test for `ItemDropped`. Update the auto-path doc section and the README feature line. Check: tests, lint, `tsc`, build.
  Visible after: explore picks up gold and every item that keeps you unburdened, logs the ones it leaves, and never re-takes what you dropped.
  Needs you: play one or two floors with `o` (one volcanic if reachable): explore should feel like walking the dungeon yourself, never loop in place, never step on lava, pick up what fits, leave what would burden you (at the end)
  Decided during the run: an item that arrives under the player (path of length 0) is picked up synchronously, at the start of `startExplore` and on reaching an item target, instead of on an extra timer tick, so the overlay never sits empty while the walk is still active (the E4 tests end their loops on an empty overlay). Also: a newly seen fitting item makes a frontier walk re-plan at once, so items still win over frontiers while walking, and the seen set only holds items visible during an explore (backlog line added for items seen before `o`). Alternative: pick up on the next tick; re-plan only on reaching the target. Change in `AutoPathController` (`startExplore`, `advanceExplore`, `arriveAtItems`); no later item builds on it.

## Finishing

Move the hazard-avoidance and auto-loot weight-rule choices to `docs/decisions.md` only if they pass its test; delete this plan in the final commit.
