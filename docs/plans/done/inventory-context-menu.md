# Plan: Inventory & Equipment Right-Click Context Menu

## Summary

Extend the existing right-click context menu system to work on inventory
slots in the Inventory panel and equipment slots in the Equipment grid.
Right-clicking an inventory item shows actions like Use, Equip, Drop.
Right-clicking an equipped item shows Unequip. Reuses the existing
`ContextMenu.tsx` component, `contextMenu` signal, CSS, and dismiss logic —
only new entry builder functions and `onContextMenu` event hooks are needed.

## Requirements (EARS)

- WHEN the player right-clicks an item in the inventory panel, THE SYSTEM
  SHALL display a context menu near the cursor with actions relevant to
  that item type.
- WHEN the inventory item has an `itemEffect` (consumable), THE SYSTEM SHALL
  include a "Use" option that submits `useItem` with the item's index.
- WHEN the inventory item has an `equippableSlot`, THE SYSTEM SHALL include
  an "Equip" option that submits `equipToSlot` with the item's index and
  target slot.
- THE SYSTEM SHALL always include a "Drop" option for any inventory item
  that submits `dropItem` with the item's index.
- WHEN the player right-clicks an occupied equipment slot, THE SYSTEM SHALL
  display a context menu with an "Unequip" option that submits `unequip`
  with the slot identifier.
- WHEN the player right-clicks an empty equipment slot, THE SYSTEM SHALL
  suppress the browser context menu and show nothing.
- WHEN the player selects a context menu action, THE SYSTEM SHALL execute
  the action and close the menu.
- WHEN the player presses Escape, clicks outside the menu, or any dismiss
  trigger fires, THE SYSTEM SHALL close the menu (existing behavior).

## Architecture

### Reused (unchanged)

| Component | Path |
|-----------|------|
| ContextMenu component | `src/ui/components/ContextMenu.tsx` |
| contextMenu signal | `src/ui/store.ts` |
| CSS | `src/ui/components/context-menu.module.css` |
| Positioning | `src/ui/tooltip-position.ts` |
| Dismiss logic | Built into ContextMenu.tsx |

### New / Modified

| File | Change |
|------|--------|
| `src/ui/inventory-menu-entries.ts` | **NEW** — entry builders |
| `src/ui/inventory-menu-entries.test.ts` | **NEW** — unit tests |
| `src/ui/panels/InventoryPanel.tsx` | Add `onContextMenu` to `InvSlot` |
| `src/ui/components/equipment-grid.tsx` | Add `onContextMenu` to `EquipCell` |

### Entry Builder Design

```ts
buildInventoryMenuEntries(index, item, submitAction) → ContextMenuEntry[]
buildEquipmentMenuEntries(slot, info, submitAction) → ContextMenuEntry[]
```

Inventory entries (ordered):

1. "🧪 Use" — if `item.itemEffect` exists
2. "🛡️ Equip" — if `item.equippableSlot` exists
3. "🗑️ Drop" — always

Equipment entries:

1. "📤 Unequip" — always (only shown when slot occupied)

## Checklist

- [x] Create `src/ui/inventory-menu-entries.ts` with both builder functions
- [x] Create `src/ui/inventory-menu-entries.test.ts` with tests
- [x] Wire `onContextMenu` into `InvSlot` in InventoryPanel.tsx
- [x] Wire `onContextMenu` into `EquipCell` in equipment-grid.tsx
- [x] Verify build, lint, and all tests pass
- [x] Peer review and fix issues
- [x] Update docs (features.md, technical docs)

## Decisions

- **No examine for items**: Items are fully described by their tooltip. No
  `examine` action needed (unlike enemies with hidden stats).
- **Drop always last**: Destructive action placed last to reduce misclicks.
- **No equip requirements check**: The `equipToSlot` action already validates
  requirements server-side and logs a failure message. No need to duplicate.
- **Examine logs to chat**: For now, Examine logs item stats (heal amount,
  weapon damage, armor/shield stats) to the message log. Later it will open
  a detailed inspection window.
