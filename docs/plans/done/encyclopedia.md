---
status: done
created: 2026-04-15
last-updated: 2026-04-15
depends-on: []
blocks: []
---

# Encyclopedia Panel

A read-only knowledge panel that lets the player browse all game content
(races, classes, items, materials) in a structured, searchable way.
Future-proofed for skills, spells, and other content types.

## Design Questions (Resolved)

### Navigation model: flat lists vs. combination browser

**Decision:** Both. Three-tier browsing:

1. **Category tabs** — top-level tabs for each content domain
   (Races, Classes, Items, Materials, …future: Skills, Spells).
2. **List view** — each tab shows a flat list of entries in that category.
   Selecting one shows its standalone detail card.
3. **Combination view** — where combinations exist, the detail card
   offers a "Combine with…" picker:
   - **Race detail** → pick a class → see combined starting stats,
     starting equipment, compatibility notes.
   - **Base type detail** (e.g. Long Sword) → pick a material → see
     final computed stats (damage, AC, color, name = "Iron Long Sword").
   - **Material detail** → pick a base type → same combination card.

This gives the player three ways to find information:

- Browse races → see base stats → optionally preview a class pairing.
- Browse items by base type → see base stats → optionally preview a material.
- Browse materials → see modifier values → optionally preview on a base type.

## Content Sections

### Races tab

| Column      | Source                  |
|-------------|------------------------|
| Name        | `race.name`            |
| Glyph       | `race.glyph` / color   |
| Base HP/MP  | `race.baseHp/baseMp`   |
| HP/MP Regen | `race.baseHpRegen/baseMpRegen` |
| Base stats  | `race.baseStats`       |
| Playable?   | `race.playable`        |
| Allowed classes | derived from `classRestriction` |

**Detail card** shows full attribute table + growth rates.
**Combination picker:** select a class → shows starting equipment
for that race×class, combined notes.

### Classes tab

| Column            | Source                    |
|-------------------|---------------------------|
| Name              | `class.name`              |
| Starting equipment| `class.startingEquipment` |
| Compatible races  | derived from all races' `classRestriction` |

**Detail card** shows equipment list (resolved to material + base type names).

### Items tab (base types)

| Column   | Source              |
|----------|---------------------|
| Name     | `baseType.name`     |
| Category | `baseType.category` |
| Slot     | `baseType.slot`     |
| Glyph    | `baseType.glyph`    |

**Detail card** shows base stats (damage dice, AC, etc.),
compatible materials list.
**Combination picker:** select a material → shows final computed
name, color, and combined stats (base + material mods).

### Materials tab

| Column     | Source                   |
|------------|--------------------------|
| Name       | `material.name`          |
| Categories | `material.categories`    |
| Color      | `material.fgColor` swatch|
| Modifiers  | damageMod / acMod / etc. |

**Detail card** shows all modifier values, compatible base types.
**Combination picker:** select a base type → same combination card.

### Consumables tab

| Column | Source           |
|--------|------------------|
| Name   | template name    |
| Effect | `itemEffect`     |
| Glyph  | renderable glyph |

### Future sections (stub tabs, greyed out or hidden until content exists)

- Skills
- Spells
- Status effects

## UI / UX

- Opens as a **panel** (like character/inventory), not a modal.
  Uses existing panel system (`openDynamicPanel`).
- Panel ID: `'encyclopedia'`; toggled via a new keybind (e.g. `e` or `k`).
- **Left sidebar:** category tabs (vertical icon list or text tabs).
- **Right area:** list view → detail card (master-detail layout).
- Combination picker appears inline in the detail card, not a separate view.
- All data is **read-only** — pulled from registry functions
  (`getAllRaces`, `getAllClassIds`, `getBaseType`, `getMaterial`, etc.).
- No game-state dependency — encyclopedia shows all content regardless
  of what the player has encountered (full spoiler mode initially;
  fog-of-war / unlock tracking is a future concern).

## Data Access

No new data structures needed. All content is already registered:

- `getAllRaces()` / `getRace(id)` — `src/content/registry.ts`
- `getAllClassIds()` / `getGameClass(id)` — `src/content/registry.ts`
- `getAllMaterials()` / `getMaterial(id)` — `src/content/registry.ts`
- `getAllBaseTypes()` / `getBaseType(id)` — `src/content/registry.ts`
- Item templates — `src/content/items.ts` (consumables/junk)

Combination stat computation reuses existing builder logic
(`buildEquipmentStats` or equivalent from `src/content/builders.ts`).

## Checklist

- [x] Create `EncyclopediaPanel` Preact component with tab navigation
- [x] Implement Races tab (list + detail card)
- [x] Implement Classes tab (list + detail card)
- [x] Implement Base Types (Items) tab (list + detail card)
- [x] Implement Materials tab (list + detail card)
- [x] Implement Consumables tab (list view)
- [x] Implement combination picker (race×class, baseType×material)
- [x] Compute combined stats for item+material combinations
- [x] Register panel in panel system + add keybind
- [x] Add encyclopedia button to launcher panel
- [x] Combination stats reuse builder formulas (already tested)
- [x] Peer review
- [x] Update docs (features.md, codebase.md)
- [x] Replace ASCII glyphs with EntitySprite (tiles-aware sprite rendering)
- [x] Split monolithic EncyclopediaPanel.tsx into encyclopedia/ subfolder
- [x] Cross-tab navigation via clickable compatibility chips
- [x] Add sprites to compatible chips and equipment entries
