# Tooltips

Add hover tooltips throughout the game — lightweight info on map tiles and detailed stats in inventory/equipment panels.

## Scope

Two distinct tooltip contexts:

1. **Map tile tooltip** — appears near the cursor when hovering the canvas over a visible tile. Shows a brief summary of what's there (e.g. "Lvl 3 Orc Warrior", "Iron Sword", "Stairs down"). No full stat breakdown — that belongs to a future "right-click details panel".
2. **Inventory/equipment tooltip** — appears when hovering an item slot in the InventoryPanel or EquipmentGrid. Shows full item details: name, slot, weapon/armor/shield stats, requirements, and consumable effects.

## Requirements (EARS)

- WHEN the mouse hovers over a **visible** map tile on the canvas, THE SYSTEM SHALL display a tooltip near the cursor listing all entities on that tile (name, level for creatures, item category label for equipment).
- WHEN the mouse hovers over a **non-visible but explored** tile, THE SYSTEM SHALL display "Unexplored" or nothing (no entity details since they're not visible).
- WHEN the mouse hovers over an **unexplored** tile or leaves the canvas, THE SYSTEM SHALL hide the tooltip.
- WHEN the mouse hovers over an **inventory slot**, THE SYSTEM SHALL display a tooltip with the item's full details (name, stats, requirements).
- WHEN the mouse hovers over an **equipment slot** that contains an item, THE SYSTEM SHALL display an identical detailed tooltip.
- WHEN the mouse hovers over an **empty equipment slot**, THE SYSTEM SHALL display a tooltip showing the slot's display name (e.g. "Head", "Body", "Off Hand").
- THE SYSTEM SHALL position tooltips so they don't overflow the viewport.
- THE SYSTEM SHALL set `pointer-events: none` on all tooltips so they never steal mouse events.

## Tooltip Mockups

### Map tooltip — creature on tile

```
┌──────────────────────┐
│ Floor                 │
│ ────────────────────  │
│ 🟢 Lvl 3 Orc Warrior │
└──────────────────────┘
```

(The colored circle is the entity's glyph/sprite icon. "Lvl 3" only for creatures.)

### Map tooltip — item on tile

```
┌────────────────────┐
│ Floor               │
│ ──────────────────  │
│ ⚔ Iron Sword        │
└────────────────────┘
```

### Map tooltip — multiple entities on tile

```
┌──────────────────────┐
│ Floor                 │
│ ────────────────────  │
│ 🟢 Lvl 3 Orc Warrior │
│ ⚔ Iron Sword          │
│ ! Health Potion        │
└──────────────────────┘
```

### Map tooltip — corpse on tile

```
┌──────────────────────────┐
│ Floor                     │
│ ────────────────────────  │
│ 🟢 Orc Warrior (dead)    │
└──────────────────────────┘
```

### Map tooltip — player on tile

```
┌─────────────────┐
│ Floor            │
│ ───────────────  │
│ @ You             │
└─────────────────┘
```

### Map tooltip — stairs

```
┌────────────────┐
│ Stairs Down     │
└────────────────┘
```

(No entities section if tile is empty.)

### Map tooltip — explored but not visible

```
┌──────────────────────┐
│ Floor (out of sight)  │
└──────────────────────┘
```

### Item tooltip — weapon (inventory or equipment)

```
┌────────────────────────────┐
│ Iron Sword                  │
│ ─────────────────────────── │
│ Weapon · Main Hand          │
│                             │
│ Damage    1d6 + 2           │
│ Accuracy  +3                │
│ Crit      5% (×2.0)        │
│ Armor Pen 2 flat            │
│                             │
│ Requires: STR 8             │
└────────────────────────────┘
```

Stats only shown when non-zero. "Requires" row only if requirements exist.

### Item tooltip — armor

```
┌────────────────────────────┐
│ Iron Chainmail              │
│ ─────────────────────────── │
│ Armor · Body                │
│                             │
│ AC  +4                      │
│ EV  -1                      │
└────────────────────────────┘
```

### Item tooltip — shield

```
┌────────────────────────────┐
│ Wooden Buckler              │
│ ─────────────────────────── │
│ Shield · Off Hand           │
│                             │
│ Block     25%               │
│ Block Val 3                 │
│ Blocks/T  1                 │
└────────────────────────────┘
```

### Item tooltip — consumable

```
┌────────────────────────────┐
│ Health Potion               │
│ ─────────────────────────── │
│ Consumable                  │
│                             │
│ Heals 8 HP                  │
└────────────────────────────┘
```

### Empty equipment slot tooltip

```
┌──────────┐
│ Off Hand  │
└──────────┘
```

Just the slot's display name, nothing else.

### Visual style notes

- Dark background (`#111` at ~95% opacity), thin `#444` border, 3px border-radius — consistent with existing panel style.
- Monospace font matching the rest of the UI.
- Item name colored with the item's `fgColor`.
- Stat labels in `#777`, stat values in `#ccc`.
- Category/slot line in `#555`.
- Separator is a thin horizontal rule (`border-bottom: 1px solid #333`).
- Max-width ~240px for map tooltips, ~280px for item tooltips.
- Always `pointer-events: none`.

## Design

### Data flow — map tooltip

The `hoveredTile` signal already tracks the map coordinate under the cursor. A new `EngineActions` method `getTileTooltipData(x, y)` will query the `World` and `GameMap` to build a lightweight `TileTooltipData` object:

```ts
interface TileTooltipEntity {
  name: string;
  level?: number;        // creatures only
  glyph: string;
  fgColor: string;
  spriteKey?: string;
  materialId?: string;
  dead?: boolean;
  isPlayer?: boolean;
  itemCategory?: string; // 'weapon' | 'armor' | 'shield' | 'accessory' | 'consumable'
}

interface TileTooltipData {
  tileLabel: string;          // "Floor" | "Wall" | "Stairs Down"
  visible: boolean;
  explored: boolean;
  entities: TileTooltipEntity[];
}
```

A new `<MapTooltip />` Preact component subscribes to `hoveredTile` and a `mouseClientPos` signal (new — tracks `clientX/clientY` from the canvas `mousemove`). When `hoveredTile` is non-null and the tile is visible, it calls `getTileTooltipData()` and renders a positioned tooltip.

### Data flow — item tooltip

`InventoryItemInfo` and `EquipmentSlotInfo` in the store currently carry only display fields (name, glyph, fgColor, spriteKey, materialId). They need to be enriched with stat data so the tooltip can render without calling back to the engine.

New fields on `InventoryItemInfo` and `EquipmentSlotInfo`:

```ts
// Added to both interfaces
weaponStats?: WeaponStats;
armorStats?: ArmorStats;
shieldStats?: ShieldStats;
requirements?: EquipRequirements;
itemEffect?: ItemEffect;
```

`Game.syncPlayerStatus()` already builds these objects — it just needs to include the extra component data.

A new `<ItemTooltip />` Preact component renders on hover over `.item-slot` elements. It reads stat data from a signal (or from props passed by the slot component).

### Tooltip positioning

A shared utility positions the tooltip relative to the mouse:

```ts
function computeTooltipPosition(
  mouseX: number, mouseY: number,
  tooltipW: number, tooltipH: number,
): { left: number; top: number }
```

Default placement: 12px right and 12px below cursor. Flip to left/above if it would overflow the viewport (using `window.innerWidth`/`innerHeight`).

### Component structure

```
src/ui/components/
  MapTooltip.tsx       — subscribes to hoveredTile + mouseClientPos, calls getTileTooltipData
  ItemTooltip.tsx      — receives item data as props, renders stat details
  tooltip-position.ts  — shared positioning utility
```

`MapTooltip` is rendered in `App.tsx` alongside the panels.
`ItemTooltip` is rendered inside `InvSlot` and `EquipCell` via `onMouseEnter`/`onMouseLeave` state.

### Styling

New CSS classes in `style.css`:

- `.tooltip` — shared base (position fixed, pointer-events none, monospace, dark bg, border, z-index above panels)
- `.tooltip--map` — map-specific sizing
- `.tooltip--item` — item-specific sizing
- `.tooltip__name` — entity/item name line
- `.tooltip__stat` — stat row (label + value)

## Tasks

- [x] Add `mouseClientPos` signal to `src/ui/store.ts`
- [x] Update `mousemove` listener in `src/main.tsx` to write `mouseClientPos`
- [x] Add `getTileTooltipData(x, y)` to `EngineActions` and implement in `Game`
- [x] Create `src/ui/components/tooltip-position.ts` — shared positioning utility
- [x] Create `src/ui/components/MapTooltip.tsx`
- [x] Enrich `InventoryItemInfo` and `EquipmentSlotInfo` with stat fields
- [x] Update `Game.syncPlayerStatus()` to populate the new stat fields
- [x] Create `src/ui/components/ItemTooltip.tsx`
- [x] Add item tooltip hover state to `InvSlot` in `InventoryPanel.tsx`
- [x] Add item tooltip hover state to `EquipCell` in `equipment-grid.tsx`
- [x] Render `<MapTooltip />` in `App.tsx`
- [x] Add tooltip CSS to `style.css`
- [x] Write tests for `getTileTooltipData` and `computeTooltipPosition`
- [x] Peer review
