# Plan: Inventory Panel (Drag-and-Drop)

## Summary

Add an InventoryPanel Preact component below StatusPanel in the right sidebar. Move equipment display from StatusPanel into InventoryPanel to keep all item management in one place. Support full drag-and-drop: equip, unequip, reorder, and drop to ground. Remove canvas inventory line once panel is complete.

## Decisions

- InventoryPanel is a **separate Preact component** below StatusPanel in the sidebar
- Equipment slots **move from StatusPanel into InventoryPanel** (all DnD self-contained in one component)
- StatusPanel keeps only: HP/MP bars, attributes (STR/DEX/INT), AC/EV, depth
- Use native **HTML5 Drag and Drop API** (no additional library)
- DnD interactions: inventory→equipment slot (equip), equipment→inventory (unequip), inventory→inventory (reorder), drag outside→ground (drop)
- New `ActionType` variants for UI-triggered actions — each consumes a turn
- Engine exposes `submitAction(action: ActionType)` via `EngineActions` for UI-originated actions
- Inventory layout: **flex-wrap container of square slots** (not fixed grid). Items flow and wrap to next line. No capacity limit.
- Item icons: **renderer-mode-aware**. Reads `rendererType` signal:
  - Tile mode → tile sprite images via `getSpriteUrl(glyph)` (`canvas.toDataURL()`)
  - ASCII mode → colored glyph character (`<span style="color: ${fgColor}">${glyph}</span>`)
  - Fallback: colored ASCII glyph if no sprite exists for a glyph in tile mode
- Equipment slots displayed as **square slots in a paper-doll cross layout** above the inventory:

  ```
         [Head]
  [MH]   [Body]   [OH]
         [Feet]
  ```

  This is a 3×3 CSS Grid with 5 occupied cells. Expandable for future slots (gloves, cloak, jewelry).
- Canvas inventory line removed after panel is working.

## Phases

### Phase 1: Data model expansion

- [x] Extend `EquipmentSlotInfo` in `store.ts`: add `glyph: string | null`, `fgColor: string | null`, `entityId: number | null`
- [x] Add `InventoryItemInfo` interface: `entityId: number`, `name: string`, `glyph: string`, `fgColor: string`, `equippableSlot: EquipmentSlot | null`
- [x] Add `inventoryItems: InventoryItemInfo[]` to `PlayerStatus`
- [x] Update `syncPlayerStatus()` in engine.ts to push inventory item data
- [x] Remove 9-item inventory cap in `player-action.ts` pickup handler

### Phase 2: Action system expansion

- [x] Add new `ActionType` variants to `src/types/actions.ts`:
  - `{ type: 'equipToSlot'; itemIndex: number; slot: EquipmentSlot }`
  - `{ type: 'unequip'; slot: EquipmentSlot }`
  - `{ type: 'reorderInventory'; fromIndex: number; toIndex: number }`
  - `{ type: 'dropItem'; itemIndex: number }`
- [x] Add handlers in `src/systems/player-action.ts`: `equipToSlot()`, `unequipToInventory()`, `reorderInventory()`, `dropItem()`

### Phase 3: Engine bridge

- [x] Add `submitAction(action: ActionType)` method to engine
- [x] Expose through `EngineActions` interface
- [x] Available in `UIContext` for Preact components

### Phase 4: Sprite data URL service

- [x] Create `src/rendering/sprite-urls.ts`
- [x] Import `generateSprites()` from `tiles.ts`
- [x] Convert each `HTMLCanvasElement` to `toDataURL('image/png')`
- [x] Export `getSpriteUrl(glyph: string): string | null`
- [x] Lazy-init: generate on first call, cache thereafter

### Phase 5: InventoryPanel component

- [x] Create `src/ui/panels/InventoryPanel.tsx`
- [x] Equipment section: 3×3 grid paper-doll layout (Head top-center, MH left, Body center, OH right, Feet bottom-center)
- [x] Each equipment slot: square with tile sprite `<img>` or empty placeholder
- [x] Inventory section: flex-wrap container of square slots, each showing tile sprite `<img>`
- [x] Read from `playerStatus` signal (same pattern as StatusPanel)
- [x] Renderer-mode-aware icons: read `rendererType` signal, show tile sprite or colored glyph
- [x] Fallback: if no sprite for glyph in tile mode, show colored ASCII character

### Phase 6: Drag-and-drop implementation

- [x] Inventory items: `draggable`, `onDragStart` sets item index in `dataTransfer`
- [x] Equipment slots: both drag source (if occupied) and drop target
- [x] Slot validation: only accept items whose `equippableSlot` matches the target slot
- [x] Ground drop: detect `dragend` when not dropped on valid target → trigger drop action
- [x] Visual feedback: highlight valid drop targets on drag, dim invalid ones

### Phase 7: StatusPanel cleanup

- [x] Remove equipment slot rendering from `StatusPanel.tsx`
- [x] Remove `EquipSlot` sub-component
- [x] StatusPanel now shows only: HP/MP, depth, STR/DEX/INT, AC/EV

### Phase 8: Canvas cleanup

- [x] Remove `renderInventory()` from `base-renderer.ts`
- [x] Adjust `fixedBottomPx` from `(1 + logLines) * logLineH` to `logLines * logLineH`
- [x] Adjust `renderLog()` position back to `vpH * cellH`

### Phase 9: CSS styling

- [x] `.inventory-panel` container styles
- [x] `.equip-grid` 3×3 CSS Grid for paper-doll equipment layout
- [x] `.inv-container` flex-wrap container for inventory slots
- [x] `.item-slot` shared square slot styling (fixed size, border, centered sprite)
- [x] `.item-slot__icon` tile sprite `<img>` sizing
- [x] `.item-slot__glyph` colored glyph styling
- [x] DnD states: `.drag-over`, `.drag-invalid`
- [x] `.item-slot--empty` placeholder styling

### Phase 10: Docs + peer review

- [x] Update `features.md`: add "Inventory panel" entry
- [x] Update `codebase.md`: describe InventoryPanel, updated StatusPanel
- [x] Update `IDEA-BOX.md`: strikethrough "Drag-and-drop inventory"
- [x] Peer review + fixes
- [x] Move this plan to `docs/plans/done/`

## Key Files

| File | Change |
|------|--------|
| `src/ui/store.ts` | Extend types, add InventoryItemInfo |
| `src/types/actions.ts` | New ActionType variants |
| `src/systems/player-action.ts` | New action handlers |
| `src/core/engine.ts` | submitAction, syncPlayerStatus update |
| `src/rendering/sprite-urls.ts` | **NEW** — sprite data URL cache for Preact icons |
| `src/ui/panels/InventoryPanel.tsx` | **NEW** — equipment + inventory grid + DnD |
| `src/ui/panels/StatusPanel.tsx` | Remove equipment section |
| `src/ui/App.tsx` | Render InventoryPanel |
| `src/rendering/base-renderer.ts` | Remove renderInventory |
| `src/style.css` | Inventory panel + DnD styles |
| `docs/features.md` | Feature entry |
| `docs/codebase.md` | Structure update |
| `docs/IDEA-BOX.md` | Strikethrough |

## Current System Reference

- **Inventory component**: `{ items: EntityId[] }` — max 9 items, enforced in player-action.ts
- **Equipment component**: `{ slots: Record<EquipmentSlot, EntityId | null> }` — 5 slots
- **EquipmentSlot**: `mainHand | offHand | body | head | feet` (const object, not enum)
- **Equippable component**: `{ slot, weaponStats?, armorStats? }` — determines which slot an item goes in
- **ItemComponent**: `{ effect: ItemEffect }` — consumables only, currently only `heal`
- **Renderable**: `{ glyph, fgColor, bgColor?, name, renderOrder }` — display info
- **useItem action**: auto-detects equippable vs consumable, handles equip-with-swap
- **computeCombatStats()**: iterates equipment slots, sums AC/EV bonuses
- **syncPlayerStatus()**: engine→signal bridge, called after runSystems()
