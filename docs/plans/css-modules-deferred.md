---
title: "CSS Modules — Deferred Components"
created: 2025-04-13
status: in-progress
parent: css-modules-migration.md
---

## Overview

Two components were deferred from the bulk CSS Modules migration because they
require behavioral refactoring before their styles can be scoped.

## 1. FloatingPanel (`fp-*`, `floating-panel`)

**Problem:** The component uses `element.closest('.floating-panel')` and
`element.closest('.fp-btn')` in JS event handlers for drag/resize detection.
CSS Modules hash class names at build time, breaking string-based DOM lookups.

**Selectors involved (~9):**
`.floating-panel`, `.fp-header`, `.fp-title`, `.fp-close`, `.fp-body`,
`.fp-resize-handle`, `.fp-btn`, plus hover/active variants.

**Refactoring plan:**

- [ ] Replace `.closest('.floating-panel')` with a ref-based check
      (`panelRef.current?.contains(event.target)`)
- [ ] Replace `.closest('.fp-btn')` similarly or use `data-*` attributes
- [ ] Verify drag, resize, and close behaviors still work
- [ ] Extract styles into `FloatingPanel.module.css`
- [ ] Update `FloatingPanel.tsx` to use module imports
- [ ] Remove dead rules from `style.css`

**Risk:** Medium — drag/resize logic is core UX; thorough manual testing required.

## 2. Inventory / Equipment (`item-slot`, `equip-grid`, `inv-container`, `drag-*`)

**Problem:** DnD feedback classes cross component boundaries:

- `.item-slot` is rendered by both `InventoryPanel` and `equipment-grid`
- `.drag-over` and `.drag-compatible` are compound selectors
  (`.item-slot.drag-over`, `.inv-container.drag-over`) toggled dynamically
- `tooltip.module.css` references `.item-slot__icon` / `.item-slot__glyph`
  via `:global()` — these must remain stable global names or the tooltip
  module's `:global()` references must be updated

**Selectors involved (~20):**
`.item-slot`, `.item-slot__icon`, `.item-slot__glyph`, `.item-slot--empty`,
`.equip-grid`, `.equip-grid__cell`, `.inv-container`, `.inventory-panel`,
`.drag-over`, `.drag-compatible`, plus compound/state variants.

**Refactoring plan:**

- [ ] Create a shared `item-slot.module.css` imported by `InventoryPanel`,
      `equipment-grid`, and `tooltip.module.css`
- [ ] Convert dynamic DnD class toggles (currently string-based) to use the
      shared module's exported class names
- [ ] Update compound selectors (`.item-slot.drag-over`) to use
      `composes` or explicit dual-class patterns from the shared module
- [ ] Update `tooltip.module.css` to import from `item-slot.module.css`
      instead of using `:global()`
- [ ] Extract `equip-grid` styles into `equipment-grid.module.css`
- [ ] Extract `inv-container` / `inventory-panel` into `InventoryPanel.module.css`
- [ ] Remove dead rules from `style.css`

**Risk:** High — DnD feedback is visual+interactive; needs both manual and
automated testing across all drag scenarios.

## Checklist

- [ ] FloatingPanel migration
- [ ] Inventory/Equipment migration
