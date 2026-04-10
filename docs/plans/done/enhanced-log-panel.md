# Enhanced Log Panel

## Overview

Merge the existing message log panel with a dedicated combat log concept into a single,
feature-rich **Log Panel** with category filters, search, detail expansion, and more.
The current `MessageLogPanel` becomes the enhanced panel — no separate "combat log" panel.

## Current State

- `MessageLog` class: flat list of `{ text, color, count }` messages
- `combat-log-listener.ts` subscribes to `DamageTaken`, `AttackMissed`, `EntityDied` events
- `ItemPickedUp`, `ItemUsed`, `LevelChanged` events exist but are NOT logged
- No categories, timestamps, filters, or search
- Panel renders all messages linearly with auto-scroll

## Requirements (EARS)

### Filtering

- WHEN the player clicks a category filter toggle, THE SYSTEM SHALL show only messages
  matching enabled categories (OR logic — multiple filters can be active).
- WHEN all filters are disabled, THE SYSTEM SHALL show all messages (treat as "no filter").
- THE SYSTEM SHALL persist filter preferences in localStorage across sessions.

### Message Categories

Each message gets a `category` tag. Proposed categories:

| Category | Icon | Color | What goes here |
|----------|------|-------|----------------|
| **Combat** | ⚔️ | `#f88` | Hits, misses, damage dealt/received, kills |
| **Loot** | 🎒 | `#fd0` | Item pickups, drops, equipment changes |
| **Discovery** | 🗺️ | `#8df` | Level changes, new area entered, stairs found |
| **System** | ⚙️ | `#888` | Game saved, settings changed, debug info |
| **Dialogue** | 💬 | `#af8` | NPC speech, lore text, inscriptions (future) |
| **Status** | 🛡️ | `#da8` | Buffs, debuffs, poison ticks, healing (future) |
| **Environment** | 🌿 | `#8a8` | Trap triggered, hazard effects, terrain (future) |

> Categories marked "future" have no events yet but the system should support them
> so new event types slot right in.

### Message Metadata

- WHEN a message is added, THE SYSTEM SHALL record:
  - `turn`: the game turn number when the message occurred
  - `category`: one of the defined categories
  - `importance`: `minor` | `normal` | `important` | `critical`
  - `detail`: optional expanded text (e.g., dice roll breakdown)

### Turn Numbers

- THE SYSTEM SHALL display a turn number separator in the log when the turn changes.
- WHEN multiple messages share the same turn, THE SYSTEM SHALL group them visually
  under a single turn header.

### Detail Expansion

- WHEN the player clicks or hovers a combat message, THE SYSTEM SHALL reveal dice roll
  detail (e.g., "Roll: 14 + 3 DEX = 17 vs EV 15").
- Detail text is optional per message. Messages without detail are not expandable.

### Search

- WHEN the player types in the search box, THE SYSTEM SHALL filter visible messages
  to those containing the search text (case-insensitive substring match).
- Search combines with category filters (AND logic: must match category AND search text).

### Importance Indicators

Messages have importance levels that affect styling:

| Importance | Style | Examples |
|------------|-------|----------|
| `minor` | Dim / smaller text | Enemy misses you, minor movement |
| `normal` | Default style | Standard hit, item pickup |
| `important` | Brighter / slight glow | Large damage, level up, rare item |
| `critical` | Bold + pulse animation | Player death, boss kill, critical hit |

### Compact vs Detailed Mode

- THE SYSTEM SHALL support two view modes toggled via a button:
  - **Compact**: single-line messages, no turn separators, no icons — dense scrollback
  - **Detailed** (default): icons, turn separators, expandable details

### ~~Bookmarks / Pins~~ — deferred to IDEA-BOX

### Scroll Behavior

- THE SYSTEM SHALL auto-scroll to the latest message when new messages arrive,
  UNLESS the player has scrolled up manually.
- WHEN the player has scrolled up, THE SYSTEM SHALL show a "↓ New messages" button
  to jump back to the bottom.

### Log Export

- WHEN the player clicks an export button, THE SYSTEM SHALL copy the visible
  (filtered) log to the clipboard as plain text.

## Design

### Data Model Changes

```typescript
// Message categories
type LogCategory =
  | 'combat'
  | 'loot'
  | 'discovery'
  | 'system'
  | 'dialogue'
  | 'status'
  | 'environment';

type LogImportance = 'minor' | 'normal' | 'important' | 'critical';

interface LogEntry {
  id: number;
  text: string;
  color: string;
  count: number;
  turn: number;
  category: LogCategory;
  importance: LogImportance;
  detail?: string;       // expandable dice/mechanic breakdown
}
```

### Store Changes

- Replace `logMessages: Signal<LogEntry[]>` with enhanced `LogEntry` type
- Add `logFilters: Signal<Set<LogCategory>>` (empty set = show all)
- Add `logSearchQuery: Signal<string>`
- Add `logViewMode: Signal<'compact' | 'detailed'>`
- Add computed `filteredLogMessages` that applies category + search filters

### MessageLog Class Changes

- `add()` gains `category`, `importance`, `turn`, optional `detail` parameters
- Deduplication only merges consecutive messages with same text AND same category
- Store enhanced metadata on each entry

### Combat Log Listener Changes

- Pass `category: 'combat'` for all combat messages
- Pass `importance` based on damage amount / event significance
- Pass `detail` with dice roll breakdown strings

### New Listeners

- Register listeners for `ItemPickedUp` → category `'loot'`
- Register listeners for `ItemUsed` → category `'loot'`
- Register listeners for `LevelChanged` → category `'discovery'`

### Panel UI Changes

- **Filter bar**: row of toggleable category pills below the title bar
- **Search input**: small text input next to filters (collapsible)
- **View mode toggle**: compact/detailed button
- **Pinned-only toggle**: bookmark filter button
- **Export button**: clipboard icon
- **Turn separators**: thin labeled dividers between turn groups
- **Expandable messages**: click to toggle detail section
- **Bookmark icon**: per-message pin toggle
- **"New messages" FAB**: appears when scrolled up

## Tasks

- [x] Extend `LogEntry` type in `store.ts` with `turn`, `category`, `importance`, `detail`
- [x] Extend `MessageLog.add()` signature with new metadata fields
- [x] Add filter/search/view-mode signals to store
- [x] Add `filteredLogMessages` computed signal
- [x] Update `combat-log-listener.ts` with categories, importance, and detail strings
- [x] Add item and discovery log listeners (or extend existing registrations)
- [x] Provide turn counter from engine so messages record the current turn
- [x] Build filter bar component (toggleable category pills)
- [x] Build search input component
- [x] Build compact/detailed view mode toggle
- [x] Build expandable message row with detail section
- [x] Build "↓ New messages" scroll-to-bottom button
- [x] Build export-to-clipboard button
- [x] Add turn separator rendering between turn groups
- [x] Style importance levels (minor dim, critical pulse)
- [x] Persist filter preferences in localStorage
- [x] Update CSS for all new log panel elements
- [x] Update `docs/features.md` and `docs/codebase.md`

## Out of Scope

- Full combat replay / event replay system (separate feature)
- Searchable regex filtering (plain substring is enough)
- Per-message timestamps (turn numbers are sufficient)
- Log persistence across sessions / saves (future — tied to save/load system)
