# Tile Stacking Indicators — Research & Proposals

> **Date**: 2025-04-15
> **Status**: Research / Pre-design
> **Context**: When multiple entities occupy the same tile (e.g., items under a corpse, gold on top of a weapon, a living actor standing on loot), only the highest-`RenderOrder` entity is visible. The player must hover the cursor and read the tooltip to discover hidden entities. This creates a discoverability problem — especially on item-heavy floors or after combat.

---

## Table of Contents

1. [Problem Analysis](#problem-analysis)
2. [Approach A — Stack Count Badge](#approach-a--stack-count-badge)
3. [Approach B — Cycling / Animated Display](#approach-b--cycling--animated-display)
4. [Approach C — Corner Item Pip Icons](#approach-c--corner-item-pip-icons)
5. [Approach D — Underline / Border Highlight](#approach-d--underline--border-highlight)
6. [Approach E — Side-Panel "Items at Feet"](#approach-e--side-panel-items-at-feet)
7. [Approach F — Combined: Badge + "Items at Feet" Panel](#approach-f--combined-badge--items-at-feet-panel)
8. [Comparison Matrix](#comparison-matrix)
9. [Recommendation](#recommendation)

---

## Problem Analysis

### Current behavior

| Layer | `RenderOrder` | What draws |
|-------|---------------|------------|
| Bottom | `Corpse (0)` | Dead enemies |
| Middle | `Item (1)` | Equipment, consumables, gold drops |
| Top | `Actor (2)` | Living enemies, the player |

Both renderers (`AsciiRenderer`, `TileRenderer`) sort by `renderOrder` ascending and draw in order. Later draws overwrite earlier ones — **only the top entity is visible per tile.**

The tooltip (`buildTileTooltipData` → `MapTooltip`) correctly lists all entities via `world.spatial.getAt(x, y)`, but the player must intentionally hover each tile to discover hidden entities.

### Why it matters

- **Missed loot**: Items dropped by killed enemies are covered by the corpse, then possibly by the player standing on the tile after the kill. The player may walk away without realizing items exist.
- **Tactical blindness**: Multiple enemies on the same tile (e.g., a living enemy standing on a dead one with loot) hide information the player needs for decisions.
- **Auto-explore impact**: If auto-explore is implemented, the system needs a way to signal "there's stuff here you haven't picked up."

### Design constraints

- Must work in **both ASCII and sprite** renderers.
- Must not create excessive visual noise — the map is already dense.
- Should be cheap to compute (runs every render frame).
- Should gracefully handle 1 entity (no indicator) vs. 2+ entities.

---

## Approach A — Stack Count Badge

**Description**: Draw a small number in the corner of a tile when it contains more than one entity (e.g., "3" in the bottom-right corner).

### How it works
- After drawing all entities, iterate tiles that have `spatial.getAt(x, y).size > 1`.
- Draw a small numeral (e.g., bold white text with a dark outline/shadow) in the bottom-right corner of the cell.
- The number represents total entity count on that tile.

### Reference games
- **Caves of Qud**: Shows item count on tiles.
- **Dwarf Fortress (Steam)**: Shows a small pile icon with count for item stacks.
- **Cataclysm: DDA**: Uses a pile glyph (`&`) when multiple items share a tile.

### Pros
| # | Pro |
|---|-----|
| 1 | **Immediately communicates quantity** — player knows "3 things here." |
| 2 | **Minimal visual footprint** — a small corner number is unobtrusive. |
| 3 | **Trivial to implement** — one extra draw pass after entities. |
| 4 | **Renderer-agnostic** — text overlay works for both ASCII and sprite modes. |
| 5 | **Zero gameplay impact** — purely visual information layer. |

### Cons
| # | Con |
|---|-----|
| 1 | **Doesn't convey what's hidden** — "3" tells you count, not contents. |
| 2 | **Can feel cluttered** after large battles with many corpses + drops. |
| 3 | **Corpse-only piles** may not be interesting enough to warrant a badge. |

### Variants
- **A1 — Items-only count**: Only count entities that are _not_ the top-drawn one (i.e., "hidden entity count"). Avoids showing "2" just because there's a corpse under an enemy.
- **A2 — Loot-only count**: Only count pickupable items (items + gold), ignoring corpses. More targeted.
- **A3 — Colored badge**: Different badge colors: white for items, yellow for gold, gray for corpses only.

---

## Approach B — Cycling / Animated Display

**Description**: When a tile has multiple entities, cycle through them visually (1–2 second interval), showing each entity's glyph/sprite in turn.

### How it works
- Track a global animation timer (mod total entity count per tile).
- On each cycle tick, select the next entity in render-order as the "displayed" one.
- The glyph/sprite changes every 1–2 seconds, creating a subtle animation.

### Reference games
- **Brogue**: Alternates between terrain features and items with a smooth color pulse.
- **DCSS (tiles mode)**: Cycles item visibility under the player with a subtle animation.

### Pros
| # | Pro |
|---|-----|
| 1 | **Shows actual contents** — the player sees each entity's appearance. |
| 2 | **No extra UI elements** — stays within the existing tile space. |
| 3 | **Naturally draws attention** to tiles with multiple entities. |

### Cons
| # | Con |
|---|-----|
| 1 | **Visually distracting** — constant animation across many tiles creates noise, especially post-battle. |
| 2 | **Confusing in ASCII mode** — a glyph that keeps changing can look like a bug. |
| 3 | **Timing-dependent** — the player might look at a tile between cycles and misread it. |
| 4 | **Complex implementation** — needs per-tile animation state, timer management, and smooth transitions. |
| 5 | **Doesn't show count** — the player doesn't know _how many_ entities exist without watching a full cycle. |

---

## Approach C — Corner Item Pip Icons

**Description**: Draw tiny 4×4 or 8×8 "pip" icons in the corners of a tile to represent hidden entity categories (weapon, potion, corpse, gold).

### How it works
- Define 3–4 pip categories: ⚔️ equipment, 🧪 consumable, 💰 gold, 💀 corpse.
- After rendering the top entity, draw matching pip icons in the tile's free corners.
- Max 3 pips (3 corners, top-right reserved for the badge count if combined).

### Reference games
- **ToME4**: Shows small icons for buffs/debuffs on entity tiles.
- **Dungeonmans**: Uses corner icons for item categories on the ground.

### Pros
| # | Pro |
|---|-----|
| 1 | **Communicates what's hidden**, not just how many. |
| 2 | **Visually compact** — small icons don't dominate the tile. |
| 3 | **Categorized information** — the player can quickly distinguish gold from weapons. |

### Cons
| # | Con |
|---|-----|
| 1 | **Hard to read at small tile sizes** — pips may be too small, especially in ASCII mode. |
| 2 | **Sprite authoring overhead** — need a set of tiny pip sprites. |
| 3 | **Limited to ~3 categories per tile** — doesn't scale to tiles with 5+ items. |
| 4 | **Most complex to implement** — category detection, layout logic, pip sprite loading. |
| 5 | **Doesn't work in ASCII mode** without a glyph-based fallback. |

---

## Approach D — Underline / Border Highlight

**Description**: Draw a colored underline or border glow on tiles that contain hidden entities beneath the top one.

### How it works
- If `spatial.getAt(x, y).size > 1`, draw a 2px colored underline at the bottom of the tile cell.
- Color encodes category: yellow = gold present, cyan = item present, gray = corpse only.
- Can be a full border (subtle glow) or just a bottom bar.

### Reference games
- **Cogmind**: Uses colored overlays and borders to indicate tile contents and hazards.
- **Jupiter Hell**: Highlights loot tiles with a subtle glow.

### Pros
| # | Pro |
|---|-----|
| 1 | **Extremely subtle** — minimal visual noise. |
| 2 | **Easy to implement** — a colored rectangle draw after entities. |
| 3 | **Works in both renderers** — can be a background color shift in ASCII or an overlay in sprite mode. |
| 4 | **Color can encode category** (gold vs. items vs. corpses). |

### Cons
| # | Con |
|---|-----|
| 1 | **Easy to miss** — subtlety is a double-edged sword; new players may not notice. |
| 2 | **Doesn't convey count or specifics** — just "something is here." |
| 3 | **Color-only encoding** is an accessibility concern for colorblind players. |
| 4 | **May conflict** with hover highlight or other tile overlays (FOV, path preview). |

---

## Approach E — Side-Panel "Items at Feet"

**Description**: Add a small UI panel (or a line in the message log / HUD) that lists entities at the player's current tile.

### How it works
- When the player stands on a tile with >1 entity, show a short list in a "Nearby items" section of the HUD — e.g., _"At your feet: Iron Sword, Health Potion, 12 gold"_.
- Could be a persistent mini-panel, or just a one-time message when stepping onto such a tile.

### Reference games
- **NetHack**: Prints "There are several objects here." and lists them on `look`.
- **DCSS**: Shows "Things that are here:" in the message log when stepping on items.
- **Angband**: Prints item list when standing on a stack.

### Pros
| # | Pro |
|---|-----|
| 1 | **Richest information** — shows exact names and counts. |
| 2 | **No map clutter** — information lives in the HUD, not on tiles. |
| 3 | **Familiar to roguelike players** — this is the classic solution. |
| 4 | **Pairs naturally with a pickup menu** — "press `g` to pick up." |
| 5 | **Accessible** — no color-only encoding needed. |

### Cons
| # | Con |
|---|-----|
| 1 | **Only shows the player's tile** — doesn't help discover loot on distant tiles. |
| 2 | **Message spam** if the player walks across many item tiles. |
| 3 | **Doesn't help during exploration** — the player must step on every tile to discover items. |
| 4 | **Requires HUD space** — may need a new panel or section. |

---

## Approach F — Combined: Badge + "Items at Feet" Panel

**Description**: Use a stack count badge (Approach A) on the map for at-a-glance discoverability, plus an "Items at feet" message/panel for detail when the player is standing on items.

### How it works
1. **On the map**: Tiles with >1 entity get a small count badge (variant A2: loot-only count to filter noise).
2. **In the HUD**: When the player steps onto a tile with items/gold beneath them, display a one-line summary: _"At your feet: Iron Sword, 12g"_ — or, if many items, _"At your feet: 4 items (g to pick up)"_.
3. **On hover**: Existing tooltip continues to show the full list (already works).

### Reference games
This combines the most common approaches from the genre:
- **DCSS** (messages) + **Caves of Qud** (tile count indicators)
- **Cataclysm: DDA** pile glyph + message on step

### Pros
| # | Pro |
|---|-----|
| 1 | **Best of both worlds** — visual cue on map + textual detail at feet. |
| 2 | **Scalable** — badge handles discovery, panel handles specifics. |
| 3 | **Low clutter** — badge is small; "at feet" message is contextual. |
| 4 | **Accessible** — text panel doesn't rely on color alone. |
| 5 | **Incremental** — can ship badge first, add panel later. |

### Cons
| # | Con |
|---|-----|
| 1 | **Two systems to implement** — more work upfront than a single approach. |
| 2 | **Must coordinate** badge filtering with panel filtering so they agree on what counts. |

---

## Comparison Matrix

| Criterion | A: Badge | B: Cycling | C: Pips | D: Border | E: Panel | F: Badge+Panel |
|-----------|:--------:|:----------:|:-------:|:---------:|:--------:|:--------------:|
| **Discoverability (distant tiles)** | ✅ Good | ✅ Good | ✅ Good | ⚠️ Subtle | ❌ None | ✅ Good |
| **Content clarity (what's hidden)** | ⚠️ Count only | ✅ Shows each | ✅ Categories | ⚠️ Vague | ✅ Full list | ✅ Count + list |
| **Visual noise** | ⚠️ Low–Med | ❌ High | ⚠️ Medium | ✅ Low | ✅ None | ⚠️ Low–Med |
| **Works in ASCII mode** | ✅ Yes | ⚠️ Confusing | ❌ Impractical | ✅ Yes | ✅ Yes | ✅ Yes |
| **Works in sprite mode** | ✅ Yes | ✅ Yes | ✅ Yes | ✅ Yes | ✅ Yes | ✅ Yes |
| **Implementation complexity** | ✅ Low | ❌ High | ❌ High | ✅ Low | ✅ Low–Med | ⚠️ Medium |
| **Accessibility** | ⚠️ Small text | ⚠️ Animation | ⚠️ Tiny icons | ❌ Color-only | ✅ Full text | ✅ Good |
| **Roguelike genre fit** | ✅ Common | ⚠️ Uncommon | ⚠️ Rare | ⚠️ Modern | ✅ Classic | ✅ Best blend |
| **Incremental shippability** | ✅ Standalone | ❌ All-or-nothing | ❌ Needs sprites | ✅ Standalone | ✅ Standalone | ✅ Ship in parts |

---

## Recommendation

**Approach F (Badge + "Items at Feet" Panel)** — implemented incrementally:

### Phase 1 — Stack count badge (quick win)
- Add a render pass in `BaseRenderer` (shared by both renderers) that draws a small numeral in the bottom-right corner for tiles where `spatial.getAt(x, y).size > 1`.
- Use variant **A2 (loot-only count)**: count only items and gold drops, excluding corpses from the count. Corpse-only piles (no loot) get no badge — they're not actionable.
- This alone solves the primary discoverability problem: the player can scan the map and spot tiles with hidden loot.

### Phase 2 — "At your feet" message
- When the player steps onto a tile with items/gold (after a move action resolves), push a message to the combat log: _"You see here: Iron Sword, Health Potion, 12 gold."_
- If 4+ items, truncate: _"You see here: 5 items (hover or press G to pick up)."_
- This is the classic roguelike solution and gives the player detailed information without requiring a hover.

### Phase 3 (optional) — Subtle border highlight
- For players who want maximum visibility, add an option in settings to also show a colored bottom-border on loot tiles (Approach D). This is additive to the badge and can be toggled off.

### Rationale
- **Phase 1 is the highest value with lowest cost**: a single extra draw pass after entities, no new components or systems needed.
- **Phase 2 is the genre expectation**: nearly every traditional roguelike prints "You see here" on step. Players will expect it.
- The combination covers both **exploration** (badges on distant tiles) and **interaction** (text detail at the player's feet).
- Both phases work identically in ASCII and sprite modes.
- Cycling (B) and pips (C) are rejected because they add too much visual complexity for the information they convey, and cycling especially harms readability in a turn-based game.
