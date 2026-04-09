# Preact Migration for UI Layer

**Goal:** Replace vanilla DOM UIManager + screen classes with Preact components and `@preact/signals`. Canvas rendering untouched.

## Requirements (EARS)

- THE SYSTEM SHALL render all UI overlays (menus, settings, death screen) via Preact components.
- THE SYSTEM SHALL use `@preact/signals` as the reactive bridge between the imperative game engine and declarative Preact UI.
- WHEN the game engine changes UI state (e.g., player dies), THE SYSTEM SHALL update Preact signals to trigger automatic re-renders.
- THE SYSTEM SHALL preserve all existing visual behavior (CSS classes, overlay styles, button interactions).
- THE SYSTEM SHALL NOT modify the canvas rendering pipeline or ECS architecture.

## Tasks

- [x] Install preact, @preact/signals, @preact/preset-vite
- [x] Configure vite.config.ts, tsconfig.json for JSX
- [x] Update index.html (add ui-root, remove overlay divs)
- [x] Create signal store (src/ui/store.ts)
- [x] Create App.tsx root component
- [x] Create UIContext.tsx (engine action callbacks)
- [x] Create MainMenu.tsx, PauseMenu.tsx, Settings.tsx, DeathScreen.tsx
- [x] Refactor engine.ts to use signals
- [x] Refactor main.ts to mount Preact
- [x] Delete old UIManager/screen files
- [x] Build + verify
- [x] Peer review
- [x] Update docs (codebase.md, features.md, architecture.md)
