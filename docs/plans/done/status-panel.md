# Plan: Status Panel (Right Sidebar)

## Summary

Add a persistent Preact right sidebar showing player status during gameplay, replacing the canvas-drawn HUD with a declarative Preact panel.

## Decisions

- Right sidebar, 220px, visible when playing/paused only
- Replace canvas HUD (HP/MP bars, equipment display, dungeon depth) — Preact owns all status display
- Inventory display kept on canvas temporarily until inventory panel is built
- Dungeon depth only (no XP/leveling)
- Message log stays on canvas (future panel)
- PlayerStatus signal: engine pushes flat snapshot after each turn
- StatusPanel is NOT a screen — renders alongside canvas via App.tsx

## Steps

- [x] Add `PlayerStatus` interface + `EquipmentSlotInfo` + `playerStatus` signal to `store.ts`
- [x] Add `syncPlayerStatus()` to engine.ts (reads fighter, equipment, combat stats, writes flat snapshot)
- [x] Update `index.html` with flex wrapper (`#game-layout`)
- [x] Add CSS: flex layout, `.status-panel` styles (sidebar, stat bars, attributes, equipment slots, depth)
- [x] Update `base-renderer.ts`: `SIDEBAR_PX = 221`, canvas vpW subtracts sidebar width, reduce fixedBottomPx
- [x] Create `StatusPanel.tsx` component with StatBar, AttrRow, EquipSlot sub-components
- [x] Update `App.tsx` to render StatusPanel when playing/paused
- [x] Remove canvas HUD rendering (HP/MP bars, equipment, depth); keep inventory line + message log
- [x] Clear `playerStatus` on quit/new game
- [x] Peer review → fixes applied
- [x] Update docs: features.md, codebase.md, IDEA-BOX.md

## Committed

- `f88d34c` — feat(ui): add status panel sidebar replacing canvas HUD
- `1dc12da` — refactor(renderer): remove unused dungeonLevel param, rename hud fields to log
