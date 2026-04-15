# Plan: Context Menu Entity Submenus

## Summary

When multiple entities with actions share a tile, the right-click context menu
shows one row per entity (sprite + name + ▶ chevron). Hovering an entity row
opens a flyout submenu to the side with that entity's actions (Examine, Pick up,
Attack, etc.) — without repeating the entity name since it's already in the
parent row. When only 0–1 entities contribute actions, the current flat menu is
preserved unchanged.

## Requirements (EARS)

- WHEN the player right-clicks a tile containing more than one entity that
  would produce context-menu actions, THE SYSTEM SHALL display a grouped menu
  with one row per action-bearing entity showing its sprite, name, and a ▶
  chevron.
- WHEN the player hovers a grouped entity row, THE SYSTEM SHALL display a
  flyout submenu adjacent to the parent menu containing that entity's actions
  (without repeating the entity name in each action label).
- WHEN the player hovers a different grouped entity row, THE SYSTEM SHALL
  replace the current submenu with the new entity's actions.
- WHEN only 0–1 entities on a tile produce actions, THE SYSTEM SHALL display
  the current flat context menu with no grouping (no behavior change).
- THE SYSTEM SHALL append tile-level actions (Move to, Wait, Descend stairs)
  as flat entries at the bottom of the menu, never inside a submenu.
- WHEN the submenu would overflow the right edge of the viewport, THE SYSTEM
  SHALL flip it to the left side of the parent menu.
- THE SYSTEM SHALL close the entire menu (parent + submenu) on Escape key
  press or click outside.
- THE SYSTEM SHALL NOT change inventory or equipment context menus (they are
  always single-entity).

## Decisions

| Decision | Rationale |
|----------|-----------|
| Flyout (side panel) over inline expand | Matches OS context menu conventions; keeps the menu compact |
| Sprite + ▶ chevron in group headers | Clear affordance that the row is expandable |
| Threshold: `actionBearingCount > 1` | If only 1 entity has actions, flatten — a tile with 5 items but only 1 pickable stays flat |
| Tile-level actions always flat | Wait, Move, Descend are not entity-specific |
| No changes to inventory/equipment menus | They always target a single entity |
| 100ms mouseleave delay for submenu | Prevents flicker when moving mouse from parent row to submenu |

## Design

### Data Model Changes (`src/ui/store.ts`)

Extend `ContextMenuEntry`:

```typescript
export interface ContextMenuEntry {
  label: string;
  action: () => void;
  children?: ContextMenuEntry[];
  icon?: { glyph: string; fgColor: string; spriteKey?: string; materialId?: string };
}
```

Group headers have `children` populated and `action` as a no-op. `ContextMenuState`
is unchanged.

### Build Logic Changes (`src/ui/context-menu-entries.ts`)

- First pass: collect actions per entity into a
  `Map<EntityId, { entity, actions[] }>`
- Count entities with ≥1 action → `actionBearingCount`
- `actionBearingCount ≤ 1` → flatten (identical to today)
- `actionBearingCount > 1` → emit group-header per entity with `icon`,
  `children` (action labels without entity name), `action: () => {}`
- Tile-level actions appended flat at the end

### Rendering Changes (`src/ui/components/ContextMenu.tsx`)

- Local state: `activeGroup: number | null`
- Group headers render `<ItemIcon>` + name + ▶, set `activeGroup` on mouseenter
- Submenu `<ul>` positioned absolutely beside parent menu
- 100ms delay on mouseleave before closing submenu

### Style Changes (`src/ui/components/context-menu.module.css`)

- `.groupEntry` — flex row: icon + name + spacer + chevron
- `.submenu` — same visual as `.contextMenu`, absolutely positioned
- `.chevron` — muted ▶, brightens on hover

## Checklist

- [x] Extend `ContextMenuEntry` type in `src/ui/store.ts`
- [x] Refactor `buildContextMenuEntries()` with grouping logic
- [x] Update `ContextMenu.tsx` with submenu rendering and hover state
- [x] Add CSS styles for group entries, submenu, and chevron
- [x] Verify build passes (`npm run build`)
- [x] Verify tests pass (`npm test`)
- [x] Peer review
