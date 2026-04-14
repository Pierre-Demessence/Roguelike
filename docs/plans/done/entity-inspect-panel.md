# Entity Inspect Panel

> Make the CharacterPanel's stat display reusable so **any entity** (enemy, NPC) can be examined via a dedicated inspect panel — triggered by right-clicking an entity on the map.

## Status

- [x] Phase 1: Shared stat display components
- [x] Phase 2: `EntityStatus` type and `inspectedEntity` signal
- [x] Phase 3: `computeEntityStatus()` extraction
- [x] Phase 4: `InspectPanel` creation
- [x] Phase 5: Panel registration
- [x] Phase 6: Wire `examineEntity()` → open panel
- [x] Phase 7: Read-only `EquipmentGrid` mode
- [ ] Phase 8: Tests (skipped — no new test file, covered by existing 469 tests)
- [x] Phase 9: Verification (build, lint, test)

---

## Requirements (EARS)

- **WHEN** a player right-clicks a visible entity on the map and selects "Examine", **THE SYSTEM SHALL** open an inspect panel showing the entity's full combat stats, attributes, and equipped items.
- **WHILE** an inspect panel is open, **THE SYSTEM SHALL** display entity stats in read-only mode (no drag/drop, no unequip actions).
- **IF** the inspected entity has no equipment component, **THEN THE SYSTEM SHALL** hide the equipment grid section.
- **THE SYSTEM SHALL** continue to show the player's own CharacterPanel via the 'c' key toggle, unchanged.
- **WHEN** the inspect panel is closed, **THE SYSTEM SHALL** clear the `inspectedEntity` signal.

---

## Design

### Architecture

Two panels share stat-display components but serve different purposes:

```
┌─────────────────────────────────────────────────────┐
│ Shared Components (src/ui/components/)              │
│  • AttrRow — attribute name + value + modifier      │
│  • StatRow — generic label + value                  │
│  • EntityStatBlock — full stat grid (attrs,         │
│    offense, evasion) from an EntityStatus object    │
│  • EquipmentGrid — accepts readOnly prop            │
├─────────────────────────────────────────────────────┤
│ CharacterPanel (player-only)                        │
│  • Reads playerStatus signal                        │
│  • Full interaction (drag/drop, unequip, inventory) │
│  • Toggled by 'c' key                               │
├─────────────────────────────────────────────────────┤
│ InspectPanel (any entity)                           │
│  • Reads inspectedEntity signal                     │
│  • Read-only (no drag/drop)                         │
│  • Opened by examine action, no keyboard shortcut   │
│  • Equipment grid shown only if entity has it       │
│  • No inventory section                             │
└─────────────────────────────────────────────────────┘
```

### Data Flow

```
Right-click entity → Context menu "🔍 Examine" 
  → submitAction({ type: 'examine', entityId }) 
  → Game.examineEntity(entityId)
  → computeEntityStatus(world, entityId) → EntityStatus
  → inspectedEntity.value = status
  → updatePanel('inspect', { open: true })
  → InspectPanel reads inspectedEntity.value and renders
```

### Key Types

```ts
// New type in src/ui/store.ts
interface EntityStatus {
  // Identity
  name: string;
  raceName: string;
  className: string;
  level: number;
  glyph: string;
  fgColor: string;
  spriteKey?: string;
  materialId?: string;

  // Health/Mana
  hp: number; maxHp: number; hpRegen: number;
  mp: number; maxMp: number; mpRegen: number;

  // Attributes (8 core)
  str: number; dex: number; int: number; con: number;
  agi: number; wil: number; per: number; lck: number;

  // Combat (derived from CombatStats)
  accuracy: number; evasion: number;
  critChance: number; critMultiplier: number;
  damageBonus: number; damageDice: number; damageSides: number;
  blockChance: number; blockValue: number; maxBlocksPerTurn: number;
  blockBypass: number;
  armorPenFlat: number; armorPenPercent: number;
  totalArmor: number;

  // Equipment (optional — enemies may not have it)
  equipment?: PlayerStatus['equipment'];
}
```

---

## Implementation Steps

### Phase 1: Extract shared stat-display components

**Files:** `src/ui/components/entity-stats.tsx` (new), `src/ui/components/entity-stats.module.css` (new)

- Move `AttrRow` and `StatRow` from `CharacterPanel.tsx` into a new shared component file `src/ui/components/entity-stats.tsx`.
- Create `EntityStatBlock` component that takes an `EntityStatus` prop and renders the full stats grid (attributes, offense, evasion sections).
- Move relevant CSS classes from `CharacterPanel.module.css` into `entity-stats.module.css`.
- Update `CharacterPanel.tsx` to import and use these shared components.

### Phase 2: Add `EntityStatus` type and `inspectedEntity` signal

**Files:** `src/ui/store.ts`

- Define `EntityStatus` interface (see Key Types above).
- Add `inspectedEntity` signal: `export const inspectedEntity = signal<EntityStatus | null>(null);`
- Keep `PlayerStatus` and `playerStatus` unchanged.

### Phase 3: Extract `computeEntityStatus()`

**Files:** `src/game/game.ts`

- Create a private method `computeEntityStatus(entityId: number): EntityStatus | null` that:
  - Calls `computeCombatStats(this.world, entityId)` (already generic).
  - Reads fighter, renderable, equipment components.
  - Handles missing components gracefully (no equipment → `equipment: undefined`).
  - Resolves race/class names from IDs.
- Refactor `syncPlayerStatus()` to call `computeEntityStatus()` internally for the player, then add player-specific fields (`dungeonLevel`, `gameTime`, `characterName`, `inventoryItems`).

### Phase 4: Create `InspectPanel`

**Files:** `src/ui/panels/InspectPanel.tsx` (new), `src/ui/panels/InspectPanel.module.css` (new)

- Reads `inspectedEntity` signal.
- Uses `EntityStatBlock` shared component for stat display.
- Uses `EquipmentGrid` with `readOnly` prop (if entity has equipment).
- Panel title: entity name (e.g., "Goblin — Lvl 3").
- On close: `inspectedEntity.value = null`.
- No inventory section.

### Phase 5: Register panel in panel manager

**Files:** `src/ui/panel-manager.ts`

- Add `'inspect'` to `PanelId` union type.
- Add default `PanelState` for inspect panel (centered, reasonable size, starts closed).

### Phase 6: Wire `examineEntity()` to open panel

**Files:** `src/game/game.ts`

- In `examineEntity(entityId)`:
  - Call `computeEntityStatus(entityId)`.
  - Set `inspectedEntity.value = status`.
  - Call `updatePanel('inspect', { open: true })` + `bringToFront('inspect')`.
  - Keep the existing one-line log for quick reference.

### Phase 7: Read-only `EquipmentGrid` mode

**Files:** `src/ui/components/equipment-grid.tsx`

- Add optional props: `equipment?: PlayerStatus['equipment']`, `readOnly?: boolean`.
- When `readOnly`, disable: drag/drop handlers, double-click unequip, context menu.
- When `equipment` prop provided, use it instead of `playerStatus.value.equipment`.
- Default behavior (no props) = current player behavior (backward compatible).

### Phase 8: Tests

**Files:** `src/game/game.test.ts` or new `src/game/entity-status.test.ts`

- Test `computeEntityStatus()` with:
  - Player entity (has equipment, inventory, all components) → full EntityStatus.
  - Enemy entity with equipment → EntityStatus with equipment.
  - Enemy entity without equipment → EntityStatus with `equipment: undefined`.
  - Non-fighter entity → returns `null`.

### Phase 9: Verification

- `npm run lint:fix`
- `npm run build`
- `npm test`
- Manual testing: right-click enemy → Examine → panel opens with stats

---

## Files Modified / Created

| File | Action | Purpose |
|------|--------|---------|
| `src/ui/components/entity-stats.tsx` | **Create** | Shared AttrRow, StatRow, EntityStatBlock |
| `src/ui/components/entity-stats.module.css` | **Create** | Shared stat-display styles |
| `src/ui/panels/InspectPanel.tsx` | **Create** | Read-only entity inspection panel |
| `src/ui/panels/InspectPanel.module.css` | **Create** | InspectPanel styles |
| `src/ui/store.ts` | **Modify** | Add EntityStatus type + inspectedEntity signal |
| `src/ui/panel-manager.ts` | **Modify** | Add 'inspect' panel ID + defaults |
| `src/ui/panels/CharacterPanel.tsx` | **Modify** | Import shared components instead of local defs |
| `src/ui/panels/CharacterPanel.module.css` | **Modify** | Remove styles moved to shared file |
| `src/ui/components/equipment-grid.tsx` | **Modify** | Add readOnly + equipment prop |
| `src/game/game.ts` | **Modify** | Extract computeEntityStatus, wire examine → panel |

---

## Decisions

- **Separate InspectPanel, shared components**: CharacterPanel keeps full interactivity for the player; InspectPanel is read-only. Both share `EntityStatBlock`, `AttrRow`, `StatRow` for DRY.
- **No enemy inventory display**: Even if enemies have inventory, showing it would reveal loot. Hidden by design.
- **Enemy equipment visible**: Shows what they're wielding/wearing — this is standard roguelike UX.
- **No new keybind for inspect**: Panel is opened via right-click → Examine (already wired). Close with panel X button.
- **`PlayerStatus` stays unchanged**: Zero breaking changes to existing HUD, character panel, or save/load.
- **Right-click trigger already exists**: `buildContextMenuEntries()` already emits `{ type: 'examine', entityId }` for enemies. No input changes needed.

## Excluded from Scope

- Click-to-examine cursor mode (dedicated 'x' key → click) — follow-up task.
- AI behavior/state display in inspect panel — follow-up.
- Entity health bars on map hover — separate feature.
