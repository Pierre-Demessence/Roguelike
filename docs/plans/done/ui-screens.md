# UI Screens: Menu, Pause, Settings, Death

## Overview

Add four HTML/CSS overlay screens. GameState expands to `'menu' | 'playing' | 'paused' | 'dead'`. Tile renderer becomes default. Kill count tracked via EventBus.

## Subtasks

- [x] HTML overlay divs in index.html (main-menu, pause-menu, settings-screen, death-screen)
- [x] CSS overlay styles (dark/retro, monospace, matching game aesthetic)
- [x] Screen manager module (src/ui/screens.ts)
- [x] Expand GameState type to include 'menu' and 'paused'
- [x] Refactor engine: start in 'menu' state, new game init, reset flow
- [x] Wire input + screen transitions (ESC → pause, menu buttons, death screen)
- [x] Kill tracking via EntityDied subscription
- [x] Tile renderer as default (+ localStorage persistence for preference)
- [x] tsc + build verification
- [x] Update docs (architecture, codebase, features)
- [x] Peer review

## Design Decisions

- HTML/CSS overlays on top of canvas (per architecture.md UI Layer Strategy)
- Simple show/hide divs, no screen stack
- Settings tracks `settingsParent` to know where to return
- F5 shortcut remains during gameplay
- localStorage key for renderer preference
- Kill count resets on new game
