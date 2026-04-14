# Plan: Right-Click Context Menu

## Summary

Add a right-click context menu on the game canvas that shows contextual
actions for the tile under the cursor. The menu adapts its entries based on
what occupies the tile: enemies (attack/examine), items (pick up), stairs
(descend), or empty floor (move/wait). Reuses the existing `pixelToTile()`
conversion and `buildTileTooltipData()` entity lookup. Implemented as a
Preact component positioned near the cursor, dismissed on action selection,
Escape, or outside click.

## Requirements (EARS)

- WHEN the player right-clicks a visible tile on the canvas, THE SYSTEM SHALL
  display a context menu near the cursor with actions relevant to that tile.
- WHEN the player right-clicks an out-of-bounds or unexplored tile, THE
  SYSTEM SHALL suppress the browser context menu and show nothing.
- WHEN the tile contains a living enemy, THE SYSTEM SHALL include an "Attack"
  option (adjacent only) and an "Examine" option.
- WHEN the tile contains items on the ground, THE SYSTEM SHALL include a "Pick
  up" option (player tile only) or "Move to" (distant tile).
- WHEN the tile is Stairs Down and the player is on it, THE SYSTEM SHALL
  include a "Descend" option.
- WHEN the tile is empty floor, THE SYSTEM SHALL include a "Move to" option
  (if not the player's tile) or "Wait" (if the player's tile).
- WHEN the player selects a context menu action, THE SYSTEM SHALL execute the
  corresponding `ActionType` and close the menu.
- WHEN the player presses Escape, clicks outside the menu, or left-clicks the
  canvas, THE SYSTEM SHALL close the context menu without acting.
- WHILE the game state is not `'playing'`, THE SYSTEM SHALL ignore right-click.
- THE SYSTEM SHALL prevent the browser's native context menu on the canvas.

## Architecture

**Approach: Signal-driven Preact overlay** — same pattern as the tooltip.

1. **State**: New `contextMenu` signal in `src/ui/store.ts` holding
   `{ x, y, tileX, tileY, entries }` or `null`.
2. **Event**: `contextmenu` listener on canvas in `src/main.tsx` — prevents
   default, converts pixel → tile, builds entries via a new
   `buildContextMenuEntries()` helper, sets the signal.
3. **Component**: `ContextMenu.tsx` renders the entries list, positioned with
   `computeTooltipPosition()`. Each entry is a button dispatching an action.
4. **Dismiss**: Escape keydown + `mousedown` outside menu → set signal to
   `null`.
5. **Actions**: All context menu entries map to existing `ActionType` values
   (`move`, `wait`, `pickup`, `descend`) plus a new `'examine'` action type
   for inspecting entities (logs info to the message log).

### Context Menu Entry Builder

```
buildContextMenuEntries(tileX, tileY, playerX, playerY, tooltipData):
  entries = []
  dx = tileX - playerX, dy = tileY - playerY
  adjacent = max(|dx|, |dy|) <= 1
  sameTile = dx === 0 && dy === 0

  for each entity in tooltipData.entities:
    if entity is living enemy:
      if adjacent → add "⚔️ Attack {name}" → move(dx, dy)
      add "🔍 Examine {name}" → examine(entityId)
    if entity is item/equippable and sameTile:
      add "📦 Pick up" → pickup

  if tile is StairsDown and sameTile:
    add "🪜 Descend" → descend

  if !sameTile:
    if adjacent → add "🚶 Move" → move(dx, dy)
    else → add "🚶 Move to" → autoPath(tileX, tileY)

  if sameTile and no other actions:
    add "⏳ Wait" → wait

  return entries
```

## Checklist

### Phase 1: State & Types

- [x] Add `ContextMenuEntry` and `ContextMenuState` types in `src/ui/store.ts`
  - `ContextMenuEntry`: `{ label: string; action: () => void }`
  - `ContextMenuState`: `{ clientX: number; clientY: number; entries: ContextMenuEntry[] }`
- [x] Add `contextMenu` signal (`signal<ContextMenuState | null>(null)`) in
      `src/ui/store.ts`
- [x] Add `'examine'` action type to `ActionType` in `src/types/actions.ts`
  - `{ type: 'examine'; entityId: number }`

### Phase 2: Entry Builder

- [x] Create `src/ui/context-menu-entries.ts` — `buildContextMenuEntries()`
  - Accepts tile coords, player coords, `TileTooltipData`, tile type, and
    action callbacks (`submitAction`, `requestAutoPath`)
  - Returns `ContextMenuEntry[]` following the algorithm above
- [x] Unit test in `src/ui/context-menu-entries.test.ts` — verify correct
      entries for: empty floor, enemy adjacent, enemy distant, items on
      player tile, stairs on player tile, player tile with no entities

### Phase 3: Event Wiring

- [x] Add `contextmenu` event listener on canvas in `src/main.tsx`
  - `e.preventDefault()` always (suppress browser menu)
  - Guard: `gameState !== 'playing'` → return
  - Convert pixel → tile, get tooltip data via `actions.getTileTooltipData()`
  - Guard: no data or not explored → return
  - Build entries, set `contextMenu` signal
- [x] Add `getTileTooltipData(x, y)` to `EngineActions` if not already exposed
- [x] Add `getTileType(x, y)` to `EngineActions` (needed for stairs check)

### Phase 4: UI Component

- [x] Create `src/ui/components/ContextMenu.tsx` — Preact component
  - Reads `contextMenu` signal; renders nothing when `null`
  - Positioned via `computeTooltipPosition()` (reuse from tooltip)
  - Renders `<ul>` of `<li><button>` entries with hover highlight
  - On button click: execute `entry.action()`, set `contextMenu` to `null`
  - On Escape: close menu
  - On mousedown outside: close menu (use `useEffect` + document listener)
- [x] Create `src/ui/components/context-menu.module.css` — styling
  - Dark semi-transparent background matching tooltip style
  - Hover highlight with teal accent (`#4a9`)
  - Monospace font, `z-index: 110` (above tooltip's 100)
  - `pointer-events: auto` (ui-root is `pointer-events: none`)
- [x] Render `<ContextMenu />` in `src/ui/App.tsx`

### Phase 5: Examine Action

- [x] Handle `'examine'` in `src/game/game.ts` (intercepted before `runSystems`)
  - Look up entity by ID → log name, level, HP, attributes to message log
  - Does NOT consume a turn (free action)
- [x] Examine is handled in `Game.examineEntity()`, not in the system switch

### Phase 6: Dismiss Integration

- [x] Close context menu on left-click canvas (add to existing `click` handler
      in `src/main.tsx`)
- [x] Close context menu on any keyboard input (add to `handleInput` in
      `src/game/game.ts`)
- [x] Close context menu on game state change (via `handleInput` clearing on
      Escape/panel keys)

### Phase 7: Tests & Docs

- [x] Unit tests for `buildContextMenuEntries()`
- [ ] Integration: manual verify all entry types trigger correct actions
- [x] Update `docs/features.md` with context menu entry
- [ ] Move this plan to `docs/plans/done/`

## Files

| File | Change |
|---|---|
| `src/types/actions.ts` | Add `examine` action variant |
| `src/ui/store.ts` | Add `ContextMenuState` type, `contextMenu` signal |
| `src/ui/context-menu-entries.ts` | **NEW** — entry builder logic |
| `src/ui/context-menu-entries.test.ts` | **NEW** — unit tests |
| `src/ui/components/ContextMenu.tsx` | **NEW** — Preact component |
| `src/ui/components/context-menu.module.css` | **NEW** — styling |
| `src/ui/App.tsx` | Render `<ContextMenu />` |
| `src/main.tsx` | `contextmenu` listener, dismiss on click/key |
| `src/game/game.ts` | Expose `getTileTooltipData`, `getTileType` in actions |
| `src/systems/player-action.ts` | Handle `examine` action |
| `docs/features.md` | Add context menu feature entry |

## Verification

1. `npm run build` — compiles without errors
2. `npm test` — all tests pass including new entry builder tests
3. Manual: right-click empty floor → shows "Move to" option, clicking it
   moves the player
4. Manual: right-click adjacent enemy → shows "Attack" and "Examine"
5. Manual: right-click distant enemy → shows "Examine" only (no attack)
6. Manual: right-click player tile with items → shows "Pick up"
7. Manual: right-click stairs tile while on it → shows "Descend"
8. Manual: right-click player tile with nothing → shows "Wait"
9. Manual: Escape / click outside / left-click canvas → menu dismissed
10. Manual: right-click while paused or on menu screen → no menu appears
11. Manual: browser native context menu never appears on canvas

## Decisions

- **No new panel** — the context menu is a lightweight ephemeral overlay, not
  a FloatingPanel. It doesn't need drag/resize/collapse.
- **Examine is free** — examining an entity does not cost a turn. This follows
  roguelike convention and encourages exploration.
- **Reuse tooltip positioning** — `computeTooltipPosition()` already handles
  viewport edge clamping perfectly.
- **Auto-path for distant tiles** — "Move to" on non-adjacent tiles triggers
  the existing auto-path system rather than a single step, matching
  left-click behavior.
