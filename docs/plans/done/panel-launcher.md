# Plan: Panel Launcher (Quick-Access Toolbar)

## Summary

Add a new non-closable floating panel that displays icon buttons for opening/toggling other panels. This gives players a discoverable, mouse-friendly way to access all panels without memorizing keybinds. The panel is collapsible like all others but cannot be closed.

## Requirements (EARS)

- THE SYSTEM SHALL display a "Panels" floating panel containing square buttons for: Character, Inventory, Log, and Main Menu.
- THE SYSTEM SHALL render each button as a square tile with an icon (placeholder emoji/text initially, image later) and a label above or below it.
- WHEN the player clicks a panel button (Character, Inventory, Log), THE SYSTEM SHALL toggle the corresponding panel's visibility (same as pressing the keybind).
- WHEN the player clicks the Main Menu button, THE SYSTEM SHALL push the pause-menu screen onto the screen stack.
- THE SYSTEM SHALL NOT allow the Panel Launcher to be closed (no `×` button). It is always visible during gameplay.
- THE SYSTEM SHALL allow the Panel Launcher to be collapsed to its title bar, like all other floating panels.
- THE SYSTEM SHALL persist the Panel Launcher's position, collapsed state, and z-order in localStorage alongside other panels.
- WHEN a target panel is currently open, THE SYSTEM SHALL visually indicate the active state on the corresponding button (e.g., highlighted border or background).

## Decisions

| Decision | Rationale |
|----------|-----------|
| New PanelId `'launcher'` | Integrates into existing panel-manager system — gets drag, collapse, snap, z-order, persistence for free |
| `closable={false}` on FloatingPanel | FloatingPanel already supports this prop — hides the `×` button |
| Emoji placeholders for icons | Quick to implement; user noted images come later. Easy to swap to `<img>` tags |
| Horizontal button row layout | Compact; doesn't waste vertical space. Can wrap if more buttons added later |
| Main Menu button pushes `'pause-menu'` screen | Consistent with existing `Escape` key behavior in input.ts |
| Active-state highlight via signal read | Read `panels.value[targetId].open` reactively — button highlights update instantly |
| Small default size, top-left position | Unobtrusive default; player can drag anywhere |

## Data Model

New `PanelId` value: `'launcher'`

```typescript
// Added to PanelId union
export type PanelId = 'character' | 'inventory' | 'message-log' | 'launcher';

// Default state in DEFAULT_PANELS
launcher: {
  x: 8, y: 8,
  w: 220, h: 80,
  open: true, collapsed: false, zIndex: 1, bgOpacity: 0.9,
}
```

### Button Definition

```typescript
interface LauncherButton {
  label: string;
  icon: string;          // emoji for now, image path later
  action: () => void;
  isActive?: () => boolean;
}
```

## Component Design

```
PanelLauncher (src/ui/panels/PanelLauncher.tsx)
└─ FloatingPanel { id='launcher', title='Panels', closable=false, minW=120, minH=60 }
    └─ div.launcher-grid (flex row, gap)
        ├─ LauncherButton { icon='👤', label='Character', toggle='character' }
        ├─ LauncherButton { icon='🎒', label='Inventory', toggle='inventory' }
        ├─ LauncherButton { icon='📜', label='Log', toggle='message-log' }
        └─ LauncherButton { icon='☰', label='Menu', action=pushPauseMenu }
```

## Subtasks

- [x] Add `'launcher'` to `PanelId` union and `DEFAULT_PANELS` in `panel-manager.ts`
- [x] Create `src/ui/panels/PanelLauncher.tsx` component with button grid
- [x] Add `.launcher-grid` and `.launcher-btn` styles to `style.css`
- [x] Render `<PanelLauncher />` in `App.tsx` (within `showPanels` block)
- [x] Add active-state highlighting for open panels
- [x] Verify persistence, drag, collapse, snap all work
- [x] Update `docs/features.md` with Panel Launcher entry
