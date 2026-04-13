# Keybinding System — Reference Panel + Input Remapping

> Merges two IDEA-BOX items:
>
> - **Keybind reference panel** (Short) — In-game controls cheat sheet (press ?)
> - **Input remapping** (Mid) — Customizable keybindings with conflict detection

## Overview

Replace the two hardcoded key-mapping locations (`mapKeyToAction` in `input.ts`
and `PANEL_KEYS` in `panel-keys.ts`) with a single, centralized keybinding
registry. Let players view all bindings in-game and remap them with conflict
detection. Persist custom bindings to `localStorage`.

## Requirements (EARS)

| # | Requirement |
|---|-------------|
| R1 | THE SYSTEM SHALL maintain a single keybinding registry that maps logical actions to physical keys. |
| R2 | WHEN the player presses `?` (or its remapped key) WHILE in the `playing` state, THE SYSTEM SHALL display the keybind reference panel listing all actions and their current bindings. |
| R3 | WHEN the player opens the Settings screen and navigates to the Controls tab, THE SYSTEM SHALL display all rebindable actions grouped by category (Movement, Actions, UI, System). |
| R4 | WHEN the player clicks a binding slot and presses a new key, THE SYSTEM SHALL capture the key and update the binding. |
| R5 | IF the captured key is already bound to another action, THE SYSTEM SHALL display a conflict warning and offer to swap, unbind the other action, or cancel. |
| R6 | THE SYSTEM SHALL persist custom bindings to `localStorage` under a versioned key and restore them on load. |
| R7 | WHEN the player clicks "Reset to Defaults", THE SYSTEM SHALL revert all bindings to the built-in defaults. |
| R8 | THE SYSTEM SHALL expose the registry as a Preact signal so UI components react to binding changes. |

## Current Architecture (what changes)

```
Today:
  engine.ts  → keydown → mapKeyToAction()  (hardcoded in input.ts)
  panel-keys.ts → keydown → PANEL_KEYS map  (hardcoded)

After:
  engine.ts  → keydown → keybindingRegistry.resolve(key) → ActionType | PanelToggle | null
  panel-keys.ts reads from same registry (or merged into engine listener)
```

## Design

### Keybinding Registry (`src/ui/keybinding-registry.ts`)

```
BindableAction =
  | 'move-up' | 'move-down' | 'move-left' | 'move-right'
  | 'move-up-left' | 'move-up-right' | 'move-down-left' | 'move-down-right'
  | 'wait' | 'pickup' | 'descend'
  | 'toggle-renderer'
  | 'toggle-inventory' | 'toggle-character' | 'toggle-message-log'
  | 'open-help' | 'pause'

ActionCategory = 'Movement' | 'Actions' | 'UI' | 'System'

KeybindingEntry = {
  action: BindableAction
  label: string           // human-readable, e.g. "Move Up"
  category: ActionCategory
  defaultKey: string      // e.g. "ArrowUp"
  key: string             // current binding (may differ from default)
}
```

- `DEFAULT_BINDINGS: KeybindingEntry[]` — static array of defaults.
- `bindings` — Preact signal holding the current `KeybindingEntry[]`.
- `resolve(key: string): BindableAction | null` — O(1) lookup via reverse map rebuilt on change.
- `rebind(action, newKey)` — updates binding, returns conflict info if any.
- `resetDefaults()` — restores all to default.
- `save() / load()` — `localStorage` with version tag.

### Integration Points

| File | Change |
|------|--------|
| `src/ui/input.ts` | `mapKeyToAction` reads from registry instead of hardcoded map. |
| `src/ui/panel-keys.ts` | Reads panel toggle keys from registry. Consider merging listener into engine. |
| `src/game/game.ts` | Minor — calls same `mapKeyToAction`, no structural change. |
| `src/ui/store.ts` | Export `helpPanelOpen` signal (or reuse screenStack with `'help'` screen). |
| `src/ui/screens/Settings.tsx` | Add "Controls" tab with rebinding UI. |
| New: `src/ui/panels/KeybindPanel.tsx` | Read-only reference panel (floating panel like inventory). |
| `src/ui/panel-keys.ts` | Add `?` → open help binding. |
| `src/config/constants.ts` | Add `KEYBINDING_STORAGE_KEY` and `KEYBINDING_VERSION`. |

### Conflict Detection

When capturing a new key:

1. Check `bindings` for existing action using that key.
2. If conflict found → show inline warning: _"Already bound to [Move Up]. Swap / Unbind other / Cancel"_.
3. **Swap**: assigns old action the previous key of the new action.
4. **Unbind**: sets the conflicting action's key to `''` (unbound).
5. **Cancel**: aborts rebind.

### Persistence

```json
{
  "version": 1,
  "bindings": { "move-up": "ArrowUp", "pickup": "g", ... }
}
```

On load: merge with defaults (new actions get default key; removed actions are dropped).

### Keybind Reference Panel

- New floating panel registered as `'help'` in the panel system.
- Toggled via `?` key (bindable).
- Groups bindings by category, shows action label + current key.
- Read-only (remapping happens in Settings → Controls).
- Styled consistently with existing panels.

## Implementation Plan (checklist)

- [ ] **1. Create `keybinding-registry.ts`** — types, default bindings array, signal, `resolve()`, `rebind()`, `resetDefaults()`, `save()`, `load()`.
- [ ] **2. Integrate registry into `input.ts`** — replace hardcoded `KEY_MAP` with `resolve()` call.
- [ ] **3. Integrate registry into `panel-keys.ts`** — replace hardcoded `PANEL_KEYS` with registry lookups.
- [ ] **4. Add `?` binding** — `open-help` action in defaults; wire into panel toggle or screen stack.
- [ ] **5. Create `KeybindPanel.tsx`** — floating panel listing all bindings grouped by category.
- [ ] **6. Register help panel** — add to panel system (panel-keys, panel-manager defaults).
- [ ] **7. Add Controls tab to Settings** — list all bindable actions with capture UI.
- [ ] **8. Implement key capture widget** — click-to-rebind with conflict detection + swap/unbind/cancel.
- [ ] **9. Persistence** — save on every rebind, load on app init, reset button.
- [ ] **10. Update initial help message** — dynamically build from registry instead of magic string.
- [ ] **11. Manual testing** — verify rebinding, conflicts, persistence, reset, panel display.
- [ ] **12. Update docs** — technical/features.md, technical/codebase.md, roadmap/IDEA-BOX checkboxes.

## Edge Cases

- **Escape key**: Always reserved for pause/close — not rebindable.
- **Modifier keys** (Shift, Ctrl, Alt): Decide whether to support combos. Initial version: **no modifiers**, single-key only. Can extend later.
- **Duplicate key on load**: If saved data has two actions on the same key, last-write wins; emit console warning.
- **New actions added in future updates**: Merged on load — new actions get their default key automatically.

## Out of Scope (future)

- Gamepad / controller support.
- Per-context keymaps (e.g. different bindings when inventory is open).
- Modifier key combos (Ctrl+S, etc.).
- Export/import keybinding profiles.
