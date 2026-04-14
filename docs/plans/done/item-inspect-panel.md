# Item Inspect Panel

Open a floating inspect panel when examining items (ground items via right-click → Examine). Mirrors the existing entity inspect panel pattern but displays item-specific data (weapon/armor/shield stats, consumable effects, equip requirements) instead of fighter combat stats.

## Data Model

- Items have: `Renderable` (name, glyph, fgColor, spriteKey, materialId), `ItemComponent` (effect), `Equippable` (slot, weaponStats, armorStats, shieldStats, requirements)
- Reuse existing `ItemTooltip` sub-components (WeaponStatsBlock, ArmorStatsBlock, etc.) for rendering stat blocks inside the panel
- New `ItemStatus` interface in `store.ts` for the inspect data snapshot
- New `inspectedItems` signal (`Map<number, ItemStatus>`)

## Panel ID Scheme

- `item:<entityId>` prefix (like `inspect:<entityId>` for entities)
- `itemPanelId()` / `parseItemId()` helpers in `panel-manager.ts`

## Cleanup Triggers

- `startNewGame()`, `loadFromState()`, `quitToMenu()`, `startTestRoom()` — clear `inspectedItems` + `closeAllDynamic()`
- `ItemPickedUp` event — close item panel if that item was being inspected

## Phases

- [x] **Phase 1: Data model** — Add `ItemStatus` interface and `inspectedItems` signal to `store.ts`
- [x] **Phase 2: Panel ID helpers** — Add `itemPanelId()` and `parseItemId()` to `panel-manager.ts`
- [x] **Phase 3: Export stat blocks** — Export `WeaponStatsBlock`, `ArmorStatsBlock`, `ShieldStatsBlock`, `EffectBlock`, `RequirementsBlock` from `ItemTooltip.tsx`
- [x] **Phase 4: ItemInspectPanel** — Create `ItemInspectPanel.tsx` + `ItemInspectPanel.module.css`
- [x] **Phase 5: Wire examineEntity()** — Update the `else` branch in `game.ts` to build `ItemStatus`, set signal, open dynamic panel
- [x] **Phase 6: App.tsx** — Render `ItemInspectPanel` instances from `inspectedItems` map
- [x] **Phase 7: Cleanup** — Clear `inspectedItems` in `startNewGame()`, `loadFromState()`, `quitToMenu()`, `startTestRoom()`; close panel on `ItemPickedUp`
- [x] **Phase 8: Validate** — Build, lint, test; peer review fix for `startTestRoom()` cleanup
