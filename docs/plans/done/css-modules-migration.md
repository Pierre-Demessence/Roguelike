---
title: CSS Modules Migration
created: 2025-01-24
status: done
---

## Overview

Migrate from a monolithic `src/style.css` (~1038 lines, 33 BEM blocks) to co-located
CSS Modules (`.module.css` files next to each component).

## Motivation

- Styles co-located with their component for easier maintenance
- Guaranteed class name scoping (hashed at build time) — no accidental collisions
- Zero runtime overhead (Vite handles it natively)
- Smaller per-component CSS footprint, easier to reason about

## Technical Approach

**Vite** supports CSS Modules out of the box — any file named `*.module.css` is
automatically processed. No plugin or vite.config change needed.

**TypeScript** needs a module declaration so `.module.css` imports are typed:

```ts
// src/types/css-modules.d.ts
declare module '*.module.css' {
  const classes: Readonly<Record<string, string>>;
  export default classes;
}
```

**Migration per component:**

1. Extract the component's BEM block(s) from `style.css` into `ComponentName.module.css`
2. Convert BEM names to camelCase keys (e.g. `.load-row__sprite` → `.sprite`)
3. Import as `import styles from './ComponentName.module.css'` in the `.tsx`
4. Replace `class="load-row__sprite"` with `class={styles.sprite}`
5. Remove the extracted rules from `style.css`

### Naming convention in modules

Inside a `.module.css`, class names no longer need BEM prefixes — the module hash
provides scoping. Use short, descriptive names:

| Before (BEM in global) | After (in module) |
|------------------------|-------------------|
| `.load-row` | `.row` |
| `.load-row__sprite` | `.sprite` |
| `.load-row__badge--manual` | `.badgeManual` |

Hyphenated names like `.load-row__content` become `.content` and are accessed
as `styles.content` (or `styles['content']` if you keep hyphens, but camelCase is
preferred for ergonomics).

## Shared / global styles

Some CSS blocks are truly global or shared across many components:

- `overlay`, `overlay__content`, `overlay__heading` — used by all screens
- `menu-btn` and variants — used everywhere
- `menu-title`, `screen-error`, `screen-note` — utility classes

These stay in `style.css` (or a future `global.css`) and are NOT migrated to modules.

## Migration Order

Migrate one component at a time. Priority based on size and isolation:

- [x] `LoadScreen` — pilot migration (16 selectors, fully self-contained)
- [x] `CharacterPanel` — 13 selectors (incl. attr-row), self-contained
- [x] `MessageLogPanel` / `msg-log` — 24 selectors, largest block
- [x] `HudStrip` — 10 selectors
- [ ] `FloatingPanel` / `fp-*` — 9+ selectors (resize handles) — **DEFERRED**: uses `.closest()` JS lookups on class names; needs refactoring to refs first
- [x] `ItemTooltip` / `MapTooltip` / `tooltip` — 20 selectors (shared `tooltip.module.css`)
- [ ] `InventoryPanel` / `equip-grid` / `item-slot` / `inv-container` — **DEFERRED**: DnD feedback classes (`drag-over`, `drag-compatible`) cross component boundaries
- [x] `DeathScreen` / `death-stats` — 6 selectors
- [x] `Settings` / `setting-row` / `setting-toggle` — 8 selectors
- [x] `SaveScreen` / `slot-card` / `slot-list` — 14 selectors
- [x] `PanelLauncher` / `launcher-*` — 6 selectors

## What stays global

After full migration, `style.css` retains only:

- CSS reset / base styles (body, *, :root)
- `.overlay` / `.overlay__content` / `.overlay__heading`
- `.menu-btn` and all variants
- `.menu-title`, `.screen-note`, `.screen-error`, `.menu-preview`
- `.floating-panel` / `.fp-*` — deferred (JS `.closest()` lookups)
- `.inventory-panel` / `.equip-grid` / `.item-slot` / `.inv-container` / `.drag-*` — deferred (cross-component DnD feedback)
- Any future shared utility classes

**See [css-modules-deferred.md](../css-modules-deferred.md) for the deferred components plan.**
