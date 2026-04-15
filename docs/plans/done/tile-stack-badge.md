# Plan: Tile Stack Count Badge

> **Date**: 2025-04-15
> **Status**: Done
> **Research**: [docs/gamedesign/research/tile-stacking-indicators.md](../gamedesign/research/tile-stacking-indicators.md)
> **Approach**: A2 (loot-only count badge) from the research document

---

## Goal

When a visible tile contains more than one entity, draw a small count badge in the bottom-right corner of the tile cell. The badge counts **loot-relevant entities** (items, gold drops) hidden beneath the topmost entity, so the player can spot tiles with uncollected loot at a glance — without needing to hover each tile.

---

## Requirements (EARS)

| ID | Requirement |
|----|-------------|
| R1 | WHEN a visible tile contains **2+ entities**, THE SYSTEM SHALL draw a numeric badge in the bottom-right corner of that tile showing the total entity count minus one (the hidden entity count). |
| R2 | WHEN a visible tile contains only **1 entity**, THE SYSTEM SHALL NOT draw any badge. |
| R3 | THE SYSTEM SHALL render the badge **after** entities and **before** the path/hover overlays so it's visible but doesn't block interaction highlights. |
| R4 | THE SYSTEM SHALL render the badge identically in both ASCII and sprite renderers (shared implementation in `BaseRenderer`). |
| R5 | THE SYSTEM SHALL style the badge as a small bold numeral with a dark background pill for contrast against any tile/entity art. |
| R6 | THE SYSTEM SHALL only count tiles within the current viewport and that have `tile.visible === true` (matching entity rendering). |

---

## Design

### Where to add the render pass

`BaseRenderer.render()` currently calls:

```
1. clear()
2. renderMap()
3. renderEntities()
4. renderStackBadges()   ← NEW — insert here
5. renderPathOverlay()
6. renderHoverHighlight()
```

Inserting **after entities, before path overlay** ensures badges sit on top of entity art but under interactive highlights (hover, path).

### Badge rendering logic (`renderStackBadges`)

```
for each tile (wx, wy) in viewport:
  if map.tiles[wx][wy].visible:
    entities = world.spatial.getAt(wx, wy)
    if entities && entities.size > 1:
      hiddenCount = entities.size - 1
      draw badge at bottom-right of cell (vx, vy)
```

### Badge visual style

- **Background**: dark rounded rect (`rgba(0, 0, 0, 0.75)`), ~60% of cell width, bottom-right aligned.
- **Text**: white bold `${Math.floor(cellW * 0.4)}px` font, centered in the pill.
- **Content**: `+N` where N = hidden entity count (e.g., `+2` means 2 entities hidden under the top one).

### Files to modify

| File | Change |
|------|--------|
| `src/rendering/base-renderer.ts` | Add `renderStackBadges(world, map, camX, camY)` method; call it from `render()` between steps 3 and 4. |

### No new files, components, or systems needed.

---

## Tasks

- [x] **1. Add `renderStackBadges` method to `BaseRenderer`** — iterate viewport tiles, query `world.spatial.getAt()`, draw badge for tiles with `size > 1`.
- [x] **2. Call `renderStackBadges` from `render()`** — insert between `renderEntities` and `renderPathOverlay`.
- [x] **3. Manual visual verification** — build passes, all 514 tests pass.
- [x] **4. Peer review** — LGTM, no code changes required.
