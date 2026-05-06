# Player Character Indicator — Research & Proposals

> **Date**: 2025-04-15
> **Status**: Research / Pre-design
> **Context**: The player character (`@` glyph / `human` sprite) shares `RenderOrder.Actor` with all enemies. In crowded fights with multiple actors on screen, the player blends in — the only distinguishing features are the `@` glyph (ASCII) or the specific sprite (tile mode) and white color. The camera centers on the player, but that's only helpful if the viewport is small enough for the center to be obvious.

---

## Table of Contents

1. [Problem Analysis](#problem-analysis)
2. [Approach A — Pulsing Tile Highlight](#approach-a--pulsing-tile-highlight)
3. [Approach B — Colored Border / Outline](#approach-b--colored-border--outline)
4. [Approach C — Corner Marker Arrow](#approach-c--corner-marker-arrow)
5. [Approach D — Subtle Background Glow](#approach-d--subtle-background-glow)
6. [Approach E — Crosshair / Bracket Overlay](#approach-e--crosshair--bracket-overlay)
7. [Comparison Matrix](#comparison-matrix)
8. [Recommendation](#recommendation)

---

## Problem Analysis

### Current rendering

- **Player**: glyph `@`, fgColor `#fff`, spriteKey `human-warrior`, RenderOrder `Actor (2)`.
- **Enemies**: various glyphs (`d`, `D`, etc.), various colors, same RenderOrder `Actor (2)`.
- **Camera**: always centered on `cameraTarget` (the player entity). No visual cue is drawn at center.
- **No existing player-specific overlay** — the only distinction is the glyph/sprite itself.

### When it's a problem

- **Dense enemy packs**: 4+ enemies on screen, all Actor-order. In tile mode, several sprites can look similar at a glance.
- **After fast movement**: the player may move several tiles quickly (auto-explore, running); the eye hasn't tracked the motion.
- **ASCII mode**: `@` among letters like `d`, `D`, `g`, `o` can be hard to spot if colors are similar.
- **Large viewports**: when `vpW` is 60–80 columns wide, "center of screen" is not visually obvious.

### Design constraints

- Must work in both ASCII and sprite renderers (shared `BaseRenderer` implementation).
- Must be **always visible** — not dependent on hover or a keypress.
- Must not obscure the player character's glyph/sprite.
- Must be subtle enough not to dominate the screen.
- Should have negligible performance cost (drawn once per frame at one tile).

---

## Approach A — Pulsing Tile Highlight

**Description**: Draw a semi-transparent colored rectangle behind the player's tile that smoothly pulses in opacity (e.g., `rgba(100, 200, 255, 0.08–0.20)` on a sine wave).

### How it works
- In `BaseRenderer.render()`, after `renderEntities`, draw a colored rect on the player's tile.
- Opacity oscillates using `Math.sin(performance.now() / 600)` scaled to a 0.08–0.20 range.
- Color: cool blue or soft gold — different from the hover highlight (white).

### Reference games
- **Caves of Qud**: Subtle tile highlight on the player.
- **Jupiter Hell**: Player tile has a permanent glow.

### Pros
| # | Pro |
|---|-----|
| 1 | **Very noticeable** — animation draws the eye even peripherally. |
| 2 | **Doesn't obscure the character** — sits behind/under the glyph/sprite. |
| 3 | **Trivial to implement** — one `fillRect` with time-varying alpha. |

### Cons
| # | Con |
|---|-----|
| 1 | **Animation may feel distracting** in a turn-based game where nothing else moves. |
| 2 | **Clashes with hover highlight** if the player hovers their own tile. |
| 3 | **Colorblind-unfriendly** if color is the sole differentiator from hover highlight. |

---

## Approach B — Colored Border / Outline

**Description**: Draw a 1–2 px colored border (or just the bottom + right edges) around the player's tile cell.

### How it works
- After rendering entities, draw a `strokeRect` or four individual lines around the player's tile.
- Color: blue, gold, or green — must contrast with dungeon palette (brown walls, gray floors).
- Width: 1–2 px.

### Reference games
- **ToME4**: Thin green border around the player.
- **Cogmind**: Highlighted border on the player cell.

### Pros
| # | Pro |
|---|-----|
| 1 | **Clean and unobtrusive** — a thin line doesn't compete with tile content. |
| 2 | **Static — no animation**, fits the turn-based rhythm. |
| 3 | **Easy to implement** — one `strokeRect` call. |
| 4 | **Clearly distinct** from hover highlight (which is a filled rect). |

### Cons
| # | Con |
|---|-----|
| 1 | **Can be hard to see** at small cell sizes or zoomed-out views. |
| 2 | **Single-pixel lines** may render blurry if not snapped to pixel grid (half-pixel offset needed on canvas). |
| 3 | **Doesn't draw the eye** as much as other options — easy to overlook in a dense field. |

---

## Approach C — Corner Marker Arrow

**Description**: Draw small triangular arrows or chevrons pointing inward at 2–4 corners of the player's tile, forming a targeting-bracket effect.

### How it works
- After entities, draw four small L-shaped bracket strokes at the corners of the player's tile:
  ```
  ┌      ┐
     @
  └      ┘
  ```
- Drawn with `lineTo` paths, 3–4 px length per arm, 1–2 px thick.
- Color: bright cyan or gold.

### Reference games
- **DCSS (tiles)**: Bracket/arrow overlay on the player tile.
- **Nethack (Vulture's)**: Targeting brackets around the active entity.

### Pros
| # | Pro |
|---|-----|
| 1 | **Very distinctive** — a unique shape not used elsewhere in the UI. |
| 2 | **Doesn't obscure center** — brackets are at the edges of the tile. |
| 3 | **Scales well** — visible at any tile size since they're proportional. |
| 4 | **Feels natural** for a roguelike — evokes a "selected unit" pattern. |

### Cons
| # | Con |
|---|-----|
| 1 | **Slightly more complex** to draw — 8 `lineTo` calls instead of one `strokeRect`. |
| 2 | **May conflict visually** with the stack badge in the bottom-right corner. |
| 3 | **In ASCII mode**, the brackets might be confused with actual game glyphs. |

---

## Approach D — Subtle Background Glow

**Description**: Draw a radial gradient "glow" centered on the player's tile that fades outward, like a soft aura.

### How it works
- Create a `createRadialGradient` centered on the player's pixel position.
- Inner stop: `rgba(100, 180, 255, 0.15)`, outer stop: `rgba(100, 180, 255, 0.0)`.
- Radius: 1.5× cell size, so it bleeds slightly into adjacent tiles.

### Reference games
- **Brogue**: Subtle lighting effects centered on the player.
- **Hades** (not roguelike, but): Character glow / halo in busy scenes.

### Pros
| # | Pro |
|---|-----|
| 1 | **Aesthetically pleasing** — soft, organic look. |
| 2 | **Draws the eye** naturally — luminance contrast on the player's area. |
| 3 | **Doesn't add hard edges** that could clash with the tile grid. |

### Cons
| # | Con |
|---|-----|
| 1 | **Gradient rendering** is slightly more expensive than a flat fill (negligible for one tile). |
| 2 | **Leaks into adjacent tiles** — may create confusion about which tile is highlighted. |
| 3 | **Looks odd in ASCII mode** — gradients don't match the hard-edged text aesthetic. |
| 4 | **Hard to distinguish** from FOV lighting effects if those are ever added. |

---

## Approach E — Crosshair / Bracket Overlay

**Description**: Draw a thin crosshair or plus-sign centered on the player's tile, extending 2–3 px past the tile edge in each direction.

### How it works
- Draw two thin lines (horizontal + vertical) of 1 px, centered on the player's tile, extending slightly beyond the cell.
- Color: semi-transparent cyan with 50% opacity.
- Optional: gaps in the center so the player glyph/sprite is fully visible.

### Pros
| # | Pro |
|---|-----|
| 1 | **Instantly recognizable** — crosshair is a universal "you are here" indicator. |
| 2 | **Clear on any background** — lines cross through both walls and floors. |

### Cons
| # | Con |
|---|-----|
| 1 | **Feels like a cursor, not a character marker** — may confuse with hover targeting. |
| 2 | **Slightly overengineered** for the problem size. |
| 3 | **Visually noisy** — lines cutting across multiple tiles. |

---

## Comparison Matrix

| Criterion | A: Pulse | B: Border | C: Brackets | D: Glow | E: Crosshair |
|-----------|:--------:|:---------:|:-----------:|:-------:|:------------:|
| **Visibility** | ✅ High (animated) | ⚠️ Medium | ✅ High | ✅ High | ✅ High |
| **Subtlety** | ⚠️ Can be distracting | ✅ Very subtle | ✅ Subtle | ✅ Subtle | ❌ Noisy |
| **Turn-based fit** | ⚠️ Animation in static game | ✅ Static | ✅ Static | ✅ Static | ✅ Static |
| **ASCII compatibility** | ✅ Works | ✅ Works | ⚠️ Glyph confusion | ❌ Looks weird | ⚠️ Intersects glyphs |
| **Sprite compatibility** | ✅ Works | ✅ Works | ✅ Works | ✅ Works | ⚠️ Overlaps sprites |
| **Conflicts with stack badge** | ✅ None | ✅ None | ⚠️ Bottom-right | ✅ None | ✅ None |
| **Implementation complexity** | ✅ Trivial | ✅ Trivial | ⚠️ Low–Med | ⚠️ Medium | ⚠️ Low–Med |
| **Genre familiarity** | ⚠️ Uncommon | ✅ Common (ToME4) | ✅ Common (DCSS) | ⚠️ Uncommon | ❌ Not typical |

---

## Recommendation

**Approach C (Corner Brackets)** — with a small caveat.

### Rationale

- **Most distinctive**: brackets are the universal "selected entity" pattern in tactical games and tile-based roguelikes. DCSS, the closest genre reference, uses this exact approach.
- **Doesn't obscure**: the center of the tile stays clean — brackets are at the extreme corners.
- **Static**: no animation in a turn-based game. Feels cohesive.
- **Scalable**: bracket arm length is proportional to cell size, so it works at any resolution.

### Corner conflict mitigation

The stack count badge occupies the bottom-right corner. Two options:
1. **Skip the bottom-right bracket arm** when a stack badge is present on the player's tile (rare — only when the player stands on items).
2. **Draw badges on top of brackets** (badges are drawn after the new player indicator step) — the badge's dark pill will simply cover that corner bracket. Acceptable since the badge is more important than one bracket arm.

Option 2 is simpler and the z-order already handles it: the existing render pipeline draws stack badges _after_ entities.

### Suggested insert point

Add `renderPlayerIndicator(world, camX, camY)` in `BaseRenderer.render()` between `renderEntities` and `renderStackBadges`:

```
1. clear()
2. renderMap()
3. renderEntities()
4. renderPlayerIndicator()  ← NEW
5. renderStackBadges()
6. renderPathOverlay()
7. renderHoverHighlight()
```

This ensures brackets are below the stack badge (if overlapping) and below hover/path highlights.

### Alternative: Approach B (Border)

If brackets feel too "gamey" or too complex for the current visual style, a simple 1 px colored border (`strokeRect` with pixel-snapped coordinates) is the lowest-effort fallback that still solves the problem. It's less distinctive but nearly zero implementation risk.
