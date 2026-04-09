# UI Manager Refactor

**Goal:** Replace the ad-hoc screen show/hide helpers + engine-crammed button wiring with a modular UI Manager system that supports screen stacking, lifecycle hooks, and self-contained screen classes.

**Scope:** Refactor only — preserve existing 4 screens (main menu, pause, settings, death) behavior exactly. No new screens.

## Requirements (EARS)

- WHEN a screen is pushed onto the UI stack, THE SYSTEM SHALL call its `onShow()` hook and make its DOM element visible.
- WHEN a screen is popped from the UI stack, THE SYSTEM SHALL call its `onHide()` hook, hide its DOM element, and reveal the previous screen if any.
- WHEN `replace()` is called, THE SYSTEM SHALL hide the current top screen and show the replacement without revealing the screen beneath.
- THE SYSTEM SHALL support a stack-based navigation model (push/pop/replace/popAll).
- EACH screen class SHALL own its DOM element reference and wire its own button handlers.
- THE engine SHALL delegate all screen management to UIManager, removing `wireButtons()`, `settingsParent`, and direct `showScreen()`/`hideScreen()` calls.

## Design

### New files
- `src/ui/ui-screen.ts` — `UIScreen` interface
- `src/ui/ui-manager.ts` — `UIManager` class
- `src/ui/screens/main-menu.ts` — `MainMenuScreen`
- `src/ui/screens/pause-menu.ts` — `PauseMenuScreen`
- `src/ui/screens/settings.ts` — `SettingsScreen`
- `src/ui/screens/death-screen.ts` — `DeathScreen`

### Deleted files
- `src/ui/screens.ts` — replaced by UIManager

### Modified files
- `src/core/engine.ts` — use UIManager, remove ~80 lines of UI wiring

### UIScreen interface
```typescript
interface UIScreen {
  readonly id: string;
  getElement(): HTMLElement;
  onShow?(data?: Record<string, unknown>): void;
  onHide?(): void;
}
```

### UIManager API
```typescript
class UIManager {
  register(screen: UIScreen): void;
  push(id: string, data?: Record<string, unknown>): void;
  pop(): string | undefined;
  replace(id: string, data?: Record<string, unknown>): void;
  popAll(): void;
  peek(): string | undefined;
  isOpen(id: string): boolean;
}
```

### Screen classes
Each screen:
1. Finds its DOM element by ID in constructor
2. Wires its own button handlers, calling injected callbacks
3. Implements `onShow()`/`onHide()` as needed

## Tasks

- [x] Create `UIScreen` interface
- [x] Create `UIManager` class
- [x] Create 4 screen classes (MainMenu, Pause, Settings, Death)
- [x] Refactor `engine.ts` to use UIManager
- [x] Delete `src/ui/screens.ts`
- [x] Build + verify (`npx tsc`, `npm run build`)
- [x] Peer review
- [x] Update docs (codebase.md, features.md)
