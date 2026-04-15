# Plan: Player Character Corner Bracket Indicator

> **Date**: 2025-04-15
> **Status**: Done
> **Research**: [docs/gamedesign/research/player-indicator.md](../gamedesign/research/player-indicator.md)
> **Approach**: C (Corner brackets) from the research document

---

## Goal

Draw four small L-shaped bracket marks at the corners of the player's tile so the character is always visually distinct from enemies. The brackets form a targeting-frame effect:

```
┌      ┐
   @
└      ┘
```

---

## Requirements (EARS)

| ID | Requirement |
|----|-------------|
| R1 | THE SYSTEM SHALL draw four corner brackets on the player's tile every frame the player is visible on screen. |
| R2 | THE SYSTEM SHALL NOT draw brackets when the player's tile is outside the viewport. |
| R3 | THE SYSTEM SHALL render brackets after entities and before stack badges, so badges can overlap bracket corners if needed. |
| R4 | THE SYSTEM SHALL use a shared implementation in `BaseRenderer` — identical in both ASCII and sprite renderers. |
| R5 | THE SYSTEM SHALL size bracket arms proportionally to cell size (`~25%` of cell width/height). |
| R6 | THE SYSTEM SHALL use a bright, contrasting color (cyan `#0ff` or gold `#fd0`) at moderate opacity. |

---

## Design

### Render order insert point

```
1. clear()
2. renderMap()
3. renderEntities()
4. renderPlayerIndicator()   ← NEW
5. renderStackBadges()
6. renderPathOverlay()
7. renderHoverHighlight()
```

### Bracket geometry

Each bracket is two perpendicular lines meeting at a tile corner:

```
Top-Left:     moveTo(x, y+arm)        → lineTo(x, y)        → lineTo(x+arm, y)
Top-Right:    moveTo(x+w-arm, y)      → lineTo(x+w, y)      → lineTo(x+w, y+arm)
Bottom-Left:  moveTo(x, y+h-arm)      → lineTo(x, y+h)      → lineTo(x+arm, y+h)
Bottom-Right: moveTo(x+w-arm, y+h)    → lineTo(x+w, y+h)    → lineTo(x+w, y+h-arm)
```

Where `arm = Math.floor(cellW * 0.25)`, stroke width `2`, color `rgba(0, 255, 255, 0.7)`.

### Accessing the player entity

`BaseRenderer.render()` already receives `cameraTarget: EntityId`. The player is the camera target. We can use the same `cameraPos` already computed for viewport centering to derive the viewport-space coordinates of the player tile.

### Files to modify

| File | Change |
|------|--------|
| `src/rendering/base-renderer.ts` | Add `renderPlayerIndicator(camX, camY)` method; call from `render()` between steps 3 and 4. Store `cameraTarget` position as a field so `renderPlayerIndicator` can access it. |

---

## Tasks

- [x] **1. Add `renderPlayerIndicator` to `BaseRenderer`** — draw four corner bracket L-shapes on the camera target's tile.
- [x] **2. Call from `render()`** — insert between `renderEntities` and `renderStackBadges`.
- [x] **3. Build + test** — build passes, all 514 tests pass.
- [x] **4. Peer review** — LGTM, no actionable issues.
