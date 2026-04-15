# Equipment Preview in Character Creation

## Summary

Add an equipment preview panel to the character creation screen so players can see what gear their chosen class starts with before committing. Reuse the existing `EquipmentGrid` component in read-only mode.

## Motivation

Currently, players have no visibility into starting equipment until after the game begins. Showing gear during creation helps inform the class choice — especially for players unfamiliar with the loadouts.

## Requirements (EARS)

- WHEN a class is selected on the character creation screen, THE SYSTEM SHALL display the class's starting equipment in a read-only equipment grid below or beside the stat preview.
- WHEN no class is selected, THE SYSTEM SHALL display an empty equipment grid (all slots empty).
- WHEN the player switches classes, THE SYSTEM SHALL update the equipment preview to reflect the new class's starting equipment.
- THE SYSTEM SHALL reuse the existing `EquipmentGrid` component in read-only mode (no drag-and-drop, no context menus, no unequip).
- THE SYSTEM SHALL display item names, glyphs/sprites, and tooltip stats (weapon/armor/shield) on hover, consistent with the in-game equipment grid.

## Design

### Data flow

1. `CharacterCreation.tsx` already tracks `selectedClassId`.
2. New helper function `buildEquipmentPreview(classId: string): PlayerStatus['equipment']`:
   - Looks up `getGameClass(classId).startingEquipment`.
   - For each `StartingEquipmentEntry`, calls `materialItem(baseTypeId, materialId)` to get the `EntityTemplate`.
   - Extracts `Renderable` (glyph, fgColor, spriteKey), `Equippable` (slot, weaponStats, armorStats, shieldStats, requirements), `Item` (materialId), and template name from the components map.
   - Builds an `EquipmentSlotInfo` per slot, using `entityId: null` (no real entity exists).
   - Returns a full `PlayerStatus['equipment']` record (all 10 slots, most empty).
3. `CharacterCreation.tsx` passes the preview data to `<EquipmentGrid equipment={preview} readOnly />`.

### UI placement

Add the equipment grid inside the preview column (right column), below the stat block. Label it "Starting Equipment" with a section heading.

### Component reuse

`EquipmentGrid` already supports:

- `equipment` prop to override `playerStatus` signal — used for entity-inspect read-only views.
- `readOnly` prop to disable drag-and-drop, context menus, and double-click unequip.
- Sprite/glyph rendering based on `rendererType` signal.
- Hover tooltips showing item stats.

No changes to `EquipmentGrid` itself should be needed.

### Edge cases

- Class has no starting equipment (empty array) → all slots show empty labels (default behavior).
- Class is optional and none selected → show empty grid or hide section entirely.
- `materialItem` already validates base-type/material compatibility; starting equipment entries are always valid.

## Subtasks

- [x] Create `buildEquipmentPreview(classId)` helper (in `src/ui/screens/CharacterCreation.tsx` or a shared utility).
- [x] Wire the helper into `CharacterCreation.tsx` using `useMemo` — recompute when `selectedClassId` changes.
- [x] Add the `<EquipmentGrid equipment={preview} readOnly />` to the preview column with a "Starting Equipment" heading.
- [x] Style the equipment grid to fit the character creation layout (may need reduced sizing or adjusted CSS).
- [x] Handle the "no class selected" state (empty grid or hidden section).
- [x] Test: verify equipment preview updates when switching classes.
- [x] Test: verify tooltips show correct item stats on hover.
- [x] Peer review.
