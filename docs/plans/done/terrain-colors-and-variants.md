# Terrain Colors and Variants

## Goal

Add a small terrain visual layer that supports colored 1-bit floor and wall
sprites now, while keeping room for future dungeon generation to assign
materials such as basalt or marble per tile.

## Requirements

- WHEN a map tile is rendered in tile mode, THE SYSTEM SHALL resolve a terrain
  material color for that tile.
- WHEN a terrain sprite has chromakey tinting enabled, THE SYSTEM SHALL use the
  tile material id to choose the tinted terrain sprite.
- WHEN a sprite pack defines weighted variants for a terrain sprite key, THE
  SYSTEM SHALL choose one variant deterministically from the tile visual seed.
- WHEN a map is saved and loaded, THE SYSTEM SHALL preserve tile material ids
  and visual seeds.
- IF older save data does not include terrain visual fields, THEN THE SYSTEM
  SHALL infer sensible defaults.

## Tasks

- [x] Add tile material and visual seed fields with save/load defaults.
- [x] Add terrain variant resolution for tile rendering.
- [x] Extend sprite pack config/schema and example pack data.
- [x] Add focused tests for persistence and weighted selection.
- [x] Update rendering/save docs and feature notes.
- [x] Run validation and peer review.