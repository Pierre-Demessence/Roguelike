# Overview

Two components were deferred from the bulk CSS Modules migration because they
require behavioral refactoring before their styles can be scoped.

## 1. FloatingPanel (`fp-*`, `floating-panel`)

**Problem:** The component uses `element.closest('.floating-panel')` and
`element.closest('.fp-btn')` in JS event handlers for drag/resize detection.
CSS Modules hash class names at build time, breaking string-based DOM lookups.

**Selectors involved (~10):**
`.floating-panel`, `.fp-titlebar`, `.fp-title`, `.fp-controls`,
`.fp-content`, `.fp-btn`, `.fp-btn--collapse`, `.fp-btn--close`,
`.fp-opacity`, `.fp-resize` (+ `--top`, `--left`, `--right`, `--bottom`,
`--top-left`, `--top-right`, `--bottom-left`, `--corner`),
plus hover/active variants.

**Refactoring plan:**

- [x] Replace `.closest('.floating-panel')` with a ref-based check
      (`panelRef.current?.contains(event.target)`)
- [x] Replace `.closest('.fp-btn')` similarly or use `data-*` attributes
- [x] Verify drag, resize, and close behaviors still work
- [x] Extract styles into `FloatingPanel.module.css`
- [x] Update `FloatingPanel.tsx` to use module imports
- [x] Remove dead rules from `style.css`

**Risk:** Medium — drag/resize logic is core UX; thorough manual testing required.

## 2. Inventory / Equipment (`item-slot`, `equip-grid`, `inv-container`, `drag-*`)

**Problem:** DnD feedback classes cross component boundaries:

- `.item-slot` is rendered by both `InventoryPanel` and `equipment-grid`
- `.drag-over` and `.drag-compatible` are compound selectors
  (`.item-slot.drag-over`, `.inv-container.drag-over`) toggled dynamically
- `tooltip.module.css`, `ItemInspectPanel.module.css`, and
  `InspectPanel.module.css` reference `.item-slot__icon` /
  `.item-slot__glyph` via `:global()` — these must remain stable global
  names or all three modules' `:global()` references must be updated

**Selectors involved (~20):**
`.item-slot`, `.item-slot__icon`, `.item-slot__glyph`, `.item-slot--empty`,
`.equip-grid`, `.equip-grid__cell`, `.inv-container`, `.inventory-panel`,
`.drag-over`, `.drag-compatible`, plus compound/state variants.

**Refactoring plan:**

- [ ] Create a shared `item-slot.module.css` imported by `InventoryPanel`,
      `equipment-grid`, `tooltip.module.css`, `ItemInspectPanel.module.css`,
      and `InspectPanel.module.css`
- [ ] Convert dynamic DnD class toggles (currently string-based) to use the
      shared module's exported class names
- [ ] Update compound selectors (`.item-slot.drag-over`) to use
      `composes` or explicit dual-class patterns from the shared module
- [ ] Update `tooltip.module.css`, `ItemInspectPanel.module.css`, and
      `InspectPanel.module.css` to import from `item-slot.module.css`
      instead of using `:global()`
- [ ] Extract `equip-grid` styles into `equipment-grid.module.css`
- [ ] Extract `inv-container` / `inventory-panel` into `InventoryPanel.module.css`
- [ ] Remove dead rules from `style.css`

**Risk:** High — DnD feedback is visual+interactive; needs both manual and
automated testing across all drag scenarios.

## Checklist

- [x] FloatingPanel migration
- [ ] Inventory/Equipment migration
