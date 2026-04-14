# Dynamic Panel IDs (Approach B)

> Refactor the panel system from static `PanelId` union to dynamic string-based IDs, enabling per-entity inspect panels and future dynamic panel types (loot, shop, etc.).

## Status

- [x] Phase 1: Widen PanelId type and update panel-manager core
- [x] Phase 2: Update FloatingPanel component
- [x] Phase 3: Separate static vs ephemeral panels in save/load
- [x] Phase 4: Per-entity inspect panels (store + game.ts)
- [x] Phase 5: Render dynamic inspect panels in App.tsx
- [x] Phase 6: Update PanelLauncher (static panels only)
- [x] Phase 7: Clean up old single-inspect code
- [x] Phase 8: Verification (build, lint, test)

---

## Requirements (EARS)

- **WHEN** a player examines an entity that already has an open inspect panel, **THE SYSTEM SHALL** focus (bring to front) the existing panel instead of creating a duplicate.
- **WHEN** a player examines a new entity, **THE SYSTEM SHALL** create a new inspect panel with a unique ID (`inspect:<entityId>`).
- **WHEN** an inspected entity dies, **THE SYSTEM SHALL** close and remove only that entity's inspect panel.
- **WHEN** a save file is loaded or a new game starts, **THE SYSTEM SHALL** close and remove all ephemeral (dynamic) panels.
- **THE SYSTEM SHALL** only persist static panel layouts (character, inventory, message-log, minimap, launcher) in save files.
- **THE SYSTEM SHALL** allow future dynamic panel types (e.g., `loot:<id>`, `shop:<id>`) without additional panel system changes.
- **WHILE** multiple inspect panels are open, **THE SYSTEM SHALL** stagger their initial positions so they don't fully overlap.

---

## Design

### Type System

```typescript
// Static panels — known at compile time, persisted in saves
type StaticPanelId = 'character' | 'inventory' | 'message-log' | 'minimap' | 'launcher';

// All panel IDs — string-based, supports dynamic patterns
type PanelId = string;

// Helper functions (not type guards — just runtime checks)
function isStaticPanel(id: string): boolean;
function parseInspectId(id: string): number | null;  // 'inspect:42' → 42
function inspectPanelId(entityId: number): string;    // 42 → 'inspect:42'
```

### panels Signal

```typescript
// Before: Record<PanelId (union), PanelState>
// After:  Record<string, PanelState>

// DEFAULT_PANELS only contains static panels
// Dynamic panels are added/removed at runtime via new functions:
function openDynamicPanel(id: string, defaults: Partial<PanelState>): void;
function closeDynamicPanel(id: string): void;
function closeAllDynamic(): void;  // used on new game / load
```

### Save/Load Strategy

```typescript
// collectSessionSettings() — filter to static panels only
panelLayout: Object.fromEntries(
  Object.entries(panels.value).filter(([id]) => isStaticPanel(id))
)

// applySessionSettings() — merge defaults + saved, then strip any leftover dynamic panels
panels.value = { ...resetDefaults(), ...session.panelLayout };
```

### Per-Entity Data

```typescript
// Replace single inspectedEntity signal with a map
const inspectedEntities = signal<Map<number, EntityStatus>>(new Map());

// On examine: set entity status in map, open/create panel
// On entity death: remove from map, close panel
// On new game/load: clear entire map
```

### Position Staggering

New inspect panels offset by `(count * 30, count * 30)` from center, wrapping after 5 panels.

### Architecture Diagram

```
┌────────────────────────────────────────────────────────────────┐
│ panel-manager.ts                                               │
│                                                                │
│  PanelId = string                                              │
│  StaticPanelId = 'character' | 'inventory' | ...               │
│  DEFAULT_PANELS: Record<StaticPanelId, PanelState>             │
│                                                                │
│  panels signal: Record<string, PanelState>                     │
│   ├── 'character'        (static, persisted)                   │
│   ├── 'inventory'        (static, persisted)                   │
│   ├── 'message-log'      (static, persisted)                   │
│   ├── 'minimap'          (static, persisted)                   │
│   ├── 'launcher'         (static, persisted)                   │
│   ├── 'inspect:42'       (dynamic, ephemeral)                  │
│   ├── 'inspect:87'       (dynamic, ephemeral)                  │
│   └── (future: 'loot:12', 'shop:5', ...)                      │
│                                                                │
│  Functions:                                                    │
│    updatePanel(id, partial) — works for any id                 │
│    bringToFront(id) — works for any id                         │
│    togglePanel(id) — works for any id                          │
│    openDynamicPanel(id, defaults) — create + open ephemeral    │
│    closeDynamicPanel(id) — remove from signal entirely         │
│    closeAllDynamic() — remove all non-static panels            │
│    isStaticPanel(id) — check if id is in STATIC_IDS set        │
├────────────────────────────────────────────────────────────────┤
│ FloatingPanel.tsx                                              │
│   id: string (was PanelId union)                               │
│   Everything else unchanged                                    │
├────────────────────────────────────────────────────────────────┤
│ App.tsx                                                        │
│   Static panels: rendered individually (unchanged)             │
│   Dynamic panels: rendered via loop over panels signal,        │
│     filtering for 'inspect:*' keys                             │
├────────────────────────────────────────────────────────────────┤
│ store.ts                                                       │
│   inspectedEntities: signal<Map<number, EntityStatus>>         │
│     (replaces inspectedEntity + inspectedEntityId)             │
├────────────────────────────────────────────────────────────────┤
│ game.ts                                                        │
│   examineEntity(): looks up/creates inspect panel              │
│   EntityDied: removes specific entity from map + panel         │
│   startNewGame/loadFromState: closeAllDynamic()                │
└────────────────────────────────────────────────────────────────┘
```

---

## Implementation Steps

### Phase 1: Widen PanelId and update panel-manager core

**File:** `src/ui/panel-manager.ts`

- Change `PanelId` from union to `string`.
- Add `StaticPanelId` type for the known static panels.
- Add `STATIC_IDS: Set<string>` for runtime checks.
- Add `isStaticPanel(id: string): boolean` helper.
- Add `inspectPanelId(entityId: number): string` helper → ``inspect:${entityId}``.
- Add `parseInspectId(id: string): number | null` helper.
- Change `DEFAULT_PANELS` type to `Record<StaticPanelId, PanelState>`.
- Change `panels` signal type to `Record<string, PanelState>`.
- Add `openDynamicPanel(id: string, defaults: Partial<PanelState>): void` — creates panel entry if missing, opens it, brings to front.
- Add `closeDynamicPanel(id: string): void` — deletes from the record entirely.
- Add `closeAllDynamic(): void` — removes all non-static entries.
- Update `clampAll()` to iterate `Object.keys()` as `string[]` instead of `PanelId[]`.
- Update `bringToFront()` similarly.
- Keep `updatePanel`, `togglePanel`, `resetLayout` working with string keys.

### Phase 2: Update FloatingPanel component

**File:** `src/ui/components/FloatingPanel.tsx`

- Change `id: PanelId` → `id: string` in props.
- Update `getOtherPanelRects()` to iterate `Object.keys()` as `string[]`.
- Add optional `onClose` callback prop for dynamic panels (to remove from signal).
- If `onClose` provided, call it when close button clicked; otherwise default behavior (`updatePanel(id, { open: false })`).

### Phase 3: Separate static vs ephemeral in save/load

**File:** `src/persistence/settings.ts`

- `collectSessionSettings()`: filter `panels.value` entries to only `isStaticPanel(id)` keys.
- `applySessionSettings()`: merge defaults + saved layout, same as now (dynamic panels won't be in saved data).
- Update `SessionSettings.panelLayout` type to `Record<string, PanelState>` (wider but backward-compatible).

### Phase 4: Per-entity inspect panels (store + game.ts)

**Files:** `src/ui/store.ts`, `src/game/game.ts`

- Replace `inspectedEntity` + `inspectedEntityId` signals with `inspectedEntities: signal<Map<number, EntityStatus>>(new Map())`.
- `examineEntity(entityId)`:
  - Compute status.
  - Set in `inspectedEntities` map.
  - If panel `inspect:${entityId}` already open → `bringToFront()`.
  - Otherwise → `openDynamicPanel(inspectPanelId(entityId), { ...staggeredDefaults })`.
- `EntityDied` handler:
  - If `inspectedEntities` has the dead entity → remove from map, `closeDynamicPanel(inspectPanelId(entityId))`.
- `startNewGame()` and `loadFromState()`:
  - `inspectedEntities.value = new Map()`.
  - `closeAllDynamic()`.

### Phase 5: Render dynamic inspect panels in App.tsx

**Files:** `src/ui/App.tsx`, `src/ui/panels/InspectPanel.tsx`

- `InspectPanel` gains `entityId: number` prop.
- Reads status from `inspectedEntities.value.get(entityId)`.
- Passes `inspectPanelId(entityId)` as the `id` to FloatingPanel.
- Passes `onClose` callback that removes the entity from `inspectedEntities` map and calls `closeDynamicPanel`.
- `App.tsx`: Replace `{showPanels && <InspectPanel />}` with a loop:
  ```tsx
  {showPanels && [...inspectedEntities.value.keys()].map(eid =>
    <InspectPanel key={eid} entityId={eid} />
  )}
  ```

### Phase 6: Update PanelLauncher (static panels only)

**File:** `src/ui/panels/PanelLauncher.tsx`

- No changes needed — it already lists only static panels by name. `PanelId` widening doesn't affect it since it uses literal strings.

### Phase 7: Clean up old single-inspect code

**Files:** `src/ui/store.ts`, `src/game/game.ts`

- Remove `inspectedEntity` signal (replaced by `inspectedEntities` map).
- Remove `inspectedEntityId` signal (entity ID is now the map key).
- Verify no other references to removed signals.

### Phase 8: Verification

- `npm run lint:fix`
- `npm run build`
- `npm test`
- Manual: right-click enemy A → panel opens. Right-click enemy B → second panel opens. Re-examine A → first panel focuses. Kill A → its panel closes, B's stays.

---

## Files Modified / Created

| File | Action | Purpose |
|------|--------|---------|
| `src/ui/panel-manager.ts` | **Modify** | Widen PanelId, add dynamic panel functions, helpers |
| `src/ui/components/FloatingPanel.tsx` | **Modify** | String id prop, optional onClose callback |
| `src/persistence/settings.ts` | **Modify** | Filter ephemeral panels from save data |
| `src/ui/store.ts` | **Modify** | Replace single signal with Map-based signal |
| `src/game/game.ts` | **Modify** | Per-entity examine, death cleanup, closeAllDynamic |
| `src/ui/panels/InspectPanel.tsx` | **Modify** | Accept entityId prop, read from map |
| `src/ui/App.tsx` | **Modify** | Loop over inspectedEntities for rendering |

No new files required.

---

## Decisions

- **String-based PanelId**: Keeps maximum flexibility for future patterns (`loot:X`, `shop:X`) without union changes.
- **StaticPanelId type preserved**: Provides compile-time safety for static panel references (keyboard shortcuts, launcher buttons, defaults).
- **Ephemeral panels not persisted**: Inspect panels are volatile — they don't survive save/load. This avoids stale references to entities that may not exist in the loaded world.
- **FloatingPanel onClose callback**: Clean separation — static panels just toggle `open: false`, dynamic panels fully delete their entry.
- **Position staggering**: Simple offset formula prevents all inspect panels from stacking perfectly on top of each other.

## What This Enables

- Multiple inspect panels open simultaneously (one per entity).
- Future dynamic panel types with zero panel system changes:
  - `loot:<containerId>` — open loot window per chest/corpse
  - `shop:<npcId>` — per-NPC trade interface
  - `spell:<spellId>` — spell detail popups
  - `comparison:<itemId>` — compare item vs equipped
- Clean lifecycle: panels auto-close when their entity dies/despawns.
- Unified z-index management across static + dynamic panels.

## Risks & Mitigations

| Risk | Mitigation |
|------|-----------|
| Too many open panels cluttering screen | Add max-inspect-panels cap (e.g., 5) or auto-close oldest |
| Performance with many panels | Preact is efficient; Map iteration is O(n) but n ≤ ~5 |
| Type safety regression (string vs union) | StaticPanelId union preserved for compile-time checks on known panels |
| Stale EntityStatus in inspect panel | Entity death handler removes from map immediately |
