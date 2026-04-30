# Plan: DevTools Panel

## Summary

An interactive floating panel with buttons for developer/debug commands.
Actions are organized by category (Player, World, Spawn, Inspection, Debug)
and use the existing UI primitives: `FloatingPanel` for the panel shell,
`ContextMenu` with submenus for hierarchical pickers (e.g., spawn item →
base type → material), and the targeting system for spatial actions
(spawn at tile, teleport, kill specific entity).

Accessible via a button in the `PanelLauncher`. **Dev-only:** the entire
module is gated by `import.meta.env.DEV` so it tree-shakes out of
production builds. A solo player can't accidentally toggle god mode in a
release build.

**Dependency:** The targeting system (see `docs/plans/targeting-system.md`)
must be implemented first. Spatial actions (`spawn`, `tp`, `kill single`)
rely on `enterTargetingMode()`.

## Requirements (EARS)

### Panel Lifecycle

| # | Requirement |
|---|-------------|
| L1 | THE SYSTEM SHALL register a `'devtools'` static panel in the panel manager with a default position and a closed initial state, **only when `import.meta.env.DEV` is true**. |
| L2 | THE SYSTEM SHALL add a DevTools button to the `PanelLauncher` grid that toggles the devtools panel, **only when `import.meta.env.DEV` is true**. |
| L3 | WHILE the game state is not `'playing'`, THE SYSTEM SHALL disable all devtools buttons (greyed out, no-op on click). |
| L4 | THE SYSTEM SHALL NOT persist the devtools panel state in save files (transient panel). |
| L5 | WHEN built for production (`import.meta.env.DEV === false`), THE SYSTEM SHALL exclude the entire devtools module from the bundle (tree-shaken). |

### Instant Actions

| # | Requirement |
|---|-------------|
| I1 | WHEN the player clicks **Heal**, THE SYSTEM SHALL fully heal the player and re-run systems. |
| I2 | WHEN the player clicks **God Mode**, THE SYSTEM SHALL toggle invulnerability on the player and visually indicate the active state (toggle button). |
| I3 | WHEN the player clicks **Reveal Map**, THE SYSTEM SHALL force every tile's `explored` flag to true and re-run systems. |
| I4 | WHEN the player clicks **Floor Jump**, THE SYSTEM SHALL display an inline numeric input for floor number. WHEN confirmed, THE SYSTEM SHALL regenerate the dungeon at that floor (drops player on up-stairs). |
| I5 | WHEN the player clicks **Kill All Visible**, THE SYSTEM SHALL kill all enemies currently visible to the player and re-run systems. |

### Inspection Toggles (render-only, no game-state mutation)

| # | Requirement |
|---|-------------|
| V1 | WHEN the player toggles **Disable FOV**, THE SYSTEM SHALL render every explored tile as if visible. The renderer is the only consumer affected; AI perception, FOV system, and game logic still use the real `visible`/`explored` flags. |
| V2 | WHEN the player toggles **Show All Entities**, THE SYSTEM SHALL render entities regardless of the visibility cull, optionally with a dim tint for those outside live FOV. *Currently a no-op visually — every on-map entity is already drawn when its tile is lit. Becomes meaningful for upcoming hidden-entity features (undetected traps per `tile-terrain-evolution.md`, ambush/stealth enemies per `ai-behaviors.md`).* |
| V3 | THE SYSTEM SHALL NOT persist inspection toggle state in save files. Toggles are session-only. |

### Spatial Actions (via Targeting System)

| # | Requirement |
|---|-------------|
| S1 | WHEN the player clicks **Spawn Enemy**, THE SYSTEM SHALL open a context menu listing all registered enemy templates. WHEN the player selects a template, THE SYSTEM SHALL enter targeting mode (`mode: 'dev-spawn'`, no range/LOS constraints). WHEN the player confirms a tile, THE SYSTEM SHALL spawn the selected enemy at that tile and re-run systems. |
| S2 | WHEN the player clicks **Spawn Item**, THE SYSTEM SHALL open a context menu listing all base types, grouped by category (weapon, armor, shield, accessory). WHEN the player selects a base type, a submenu SHALL appear listing compatible materials. WHEN the player selects a material, THE SYSTEM SHALL enter targeting mode. WHEN the player confirms a tile, THE SYSTEM SHALL spawn the item at that tile and re-run systems. |
| S3 | WHEN the player clicks **Spawn Consumable**, THE SYSTEM SHALL open a context menu listing all registered consumable templates. WHEN the player selects a template, THE SYSTEM SHALL enter targeting mode. WHEN the player confirms a tile, THE SYSTEM SHALL spawn the item at that tile and re-run systems. |
| S4 | WHEN the player clicks **Teleport**, THE SYSTEM SHALL enter targeting mode (`mode: 'dev-tp'`, label "Teleport", no constraints). WHEN the player confirms a tile, THE SYSTEM SHALL move the player to that tile and re-run systems. |
| S5 | WHEN the player clicks **Kill**, THE SYSTEM SHALL enter targeting mode (`mode: 'dev-kill'`, label "Kill Target", validate: tile must contain a non-player entity with Fighter). WHEN the player confirms a tile, THE SYSTEM SHALL kill the entity on that tile and re-run systems. |
| S6 | WHEN the player clicks **Inspect**, THE SYSTEM SHALL enter targeting mode (`mode: 'dev-inspect'`, label "Inspect Entity", validate: tile must contain an entity). WHEN the player confirms a tile, THE SYSTEM SHALL open an inspect panel for the entity on that tile. |

### Input Actions

| # | Requirement |
|---|-------------|
| N1 | WHEN the player clicks **Set Stat**, THE SYSTEM SHALL display inline dropdowns/inputs within the panel to select an attribute and enter a numeric value. WHEN confirmed, THE SYSTEM SHALL set the player's attribute and re-run systems. |
| N2 | WHEN the player clicks **Hurt**, THE SYSTEM SHALL display an inline numeric input for damage amount. WHEN confirmed, THE SYSTEM SHALL deal that damage to the player and re-run systems. |
| N3 | WHEN the player clicks **Give Item**, THE SYSTEM SHALL open a context menu with the same base type → material hierarchy as Spawn Item. WHEN the player selects a material, THE SYSTEM SHALL add the item directly to the player's inventory and re-run systems (no targeting needed). |

### Feedback

| # | Requirement |
|---|-------------|
| F1 | WHEN any devtool action completes successfully, THE SYSTEM SHALL flash a brief confirmation message in the message log (e.g., "🛠️ Spawned Iron Dagger at (12, 8)"). |
| F2 | WHEN any devtool action mutates game state, THE SYSTEM SHALL re-run systems so the change is immediately visible. |

## Decisions

| Decision | Rationale |
|----------|-----------|
| Interactive panel instead of `window.cheat` console | Buttons with submenus and targeting are more discoverable and intuitive than memorizing command signatures. No typing, no typos. |
| Reuse `ContextMenu` for hierarchical pickers | Already supports submenus with icons (base type → material). Zero new menu UI needed. |
| Reuse targeting system for spatial actions | Already handles input interception, overlays, and validation. The targeting plan already includes a "Dev Spawn" use case. |
| Add to `PanelLauncher` (no hotkey) | Consistent with how all panels are accessed. Can add a hotkey later. |
| Always available (no dev-mode gate) | Single-player game — no competitive integrity concern. |
| Dev-only via `import.meta.env.DEV` | Even for solo play, gameplay-affecting cheats (god mode, set stat, spawn) shouldn't ship in release builds where players might toggle them accidentally and ruin a run. Tree-shaking gives us zero production cost. |
| Re-run systems after mutation | Ensures renderer picks up changes immediately without waiting for next player action. |
| Thin facade over engine internals | DevTools actions call engine/world methods — no duplication of game logic. |
| Guard on game state | Prevents confusing errors when clicking buttons from menu/death screen. |
| Panel state not saved | Dev tools are transient — no reason to persist open/closed state or position across saves. |

## Design

### Architecture

```
PanelLauncher
  └── 🛠️ DevTools button → toggles devtools panel

DevToolsPanel (FloatingPanel, id='devtools')
  ├── Player section:     Heal | God | Hurt | Set Stat
  ├── World section:      Reveal | Floor Jump | Kill All
  ├── Inspection section: Disable FOV | Show All Entities
  ├── Spawn section:      Enemy | Item | Consumable | Give Item
  └── Debug section:      Teleport | Kill | Inspect

ContextMenu (existing)
  └── used by Spawn/Give for base-type → material pickers

Targeting System (existing, from targeting-system.md)
  └── used by Spawn, Teleport, Kill, Inspect for tile selection
```

### Button Interaction Flows

**Instant (one click):**

```
[Heal] → click → full heal → refresh → log "🛠️ Healed to full"
[God]  → click → toggle flag → refresh → button shows active state
```

**Context menu → Targeting (two-step):**

```
[Spawn Item] → click → contextMenu opens:
  ├── Weapons ▶  → Dagger, Long Sword, War Axe, ...
  │                  └── click "Dagger" → submenu: Iron, Steel, Bone
  │                       └── click "Iron" → enterTargetingMode(config)
  │                            └── click tile → spawn Iron Dagger at tile → refresh
  ├── Armor ▶    → Robe, Armor, Helmet, ...
  ├── Shields ▶  → Buckler, Kite Shield, ...
  └── Accessories ▶ → Ring, Amulet
```

**Targeting only (button → click tile):**

```
[Teleport] → click → enterTargetingMode({ mode: 'dev-tp', label: 'Teleport' })
             → click tile → move player → refresh → log "🛠️ Teleported to (x, y)"
```

**Inline input:**

```
[Set Stat] → click → shows dropdown (str/agi/con/...) + number input in panel
           → fill in → click Apply → set attribute → refresh
```

### Panel Layout

The panel uses a compact button grid (similar to `PanelLauncher`), organized
into labeled sections. Each section has a small header and a row of icon
buttons.

```
┌─ DevTools ────────────────────────────────────────┐
│ Player                                       │
│  [❤️ Heal] [🛡️ God] [💔 Hurt] [📊 Stat]      │
│ World                                        │
│  [👁️ Reveal] [🪶 Jump] [💀 Kill All]           │
│ Inspection                                   │
│  [🌫️ Disable FOV] [👻 Show All]              │
│ Spawn                                        │
│  [👾 Enemy] [⚔️ Item] [🧪 Potion] [📦 Give]   │
│ Debug                                        │
│  [🔀 TP] [🎯 Kill] [🔍 Inspect]                 │
└────────────────────────────────────────┘
```

### New Files

- **`src/ui/panels/DevToolsPanel.tsx`** — The panel component. Renders
  button grid, handles click → context menu / targeting / inline input
  flows. Receives engine actions via `UIContext`.

- **`src/ui/panels/DevToolsPanel.module.css`** — Styles for the button grid,
  section headers, toggle states, inline inputs.

- **`src/game/devtools.ts`** — Pure logic layer. Functions that perform each
  cheat action (heal, god, spawn, tp, etc.). Receives `Game` internals
  (world, map, playerId) and a `refresh` callback. No UI code — the panel
  component calls these functions. Builds `TargetingConfig` objects and
  `ContextMenuEntry[]` arrays.

### Modified Files

- **`src/ui/panel-manager.ts`** — Add `'devtools'` to `StaticPanelId` union
  and `DEFAULT_PANELS`. Set `open: false` by default.

- **`src/ui/panels/PanelLauncher.tsx`** — Add a `🛠️ DevTools` button to the
  `BUTTONS` array with `panelId: 'devtools'`.

- **`src/ui/App.tsx`** — Render `<DevToolsPanel />` when `showPanels` is
  true.

- **`src/game/game.ts`** — Expose a minimal accessor object so `devtools.ts`
  can access `world`, `map`, `playerId`, and a `refresh()` method to re-run
  systems after mutations.

### Context Menu Integration

Spawn/Give buttons build `ContextMenuEntry[]` arrays dynamically from the
content registry at click time:

```ts
// Pseudocode for "Spawn Item" click handler
const entries = buildSpawnItemMenuEntries(
  getAllBaseTypes(),
  getAllMaterials(),
  (baseTypeId, materialId) => {
    enterTargetingMode({
      mode: 'dev-spawn',
      label: `Spawn ${computeDisplayName(getBaseType(baseTypeId), getMaterial(materialId))}`,
      onConfirm: (target) => { spawnItem(baseTypeId, materialId, target); refresh(); },
      onCancel: () => {},
    });
  },
);
contextMenu.value = { clientX, clientY, entries };
```

Base types are grouped by category (weapon → submenu of types → submenu of
compatible materials). Uses the existing `ContextMenuEntry.children` nesting.
`isMaterialCompatible()` from `src/types/material.ts` filters the material
list per base type.

### Targeting Configs

Each spatial action builds a minimal `TargetingConfig`:

| Action | mode | label | Constraints | onConfirm |
|--------|------|-------|-------------|-----------|
| Spawn Enemy/Item | `'dev-spawn'` | "Spawn {name}" | none | Instantiate template at tile |
| Teleport | `'dev-tp'` | "Teleport" | none | `world.move(playerId, x, y)` |
| Kill | `'dev-kill'` | "Kill Target" | validate: tile has non-player Fighter | Kill entity at tile |
| Inspect | `'dev-inspect'` | "Inspect Entity" | validate: tile has any entity | Open inspect panel |

All configs use no range, no LOS, no AoE (single tile only).

## Tasks

### Phase 1: Panel Shell & Instant Actions

- [x] **1.1** Add `'devtools'` to `StaticPanelId` and `DEFAULT_PANELS` in `panel-manager.ts`.
- [x] **1.2** Add `🛠️ DevTools` button to `PanelLauncher.tsx`.
- [x] **1.3** Create `DevToolsPanel.tsx` with section layout and button grid (buttons are no-ops initially).
- [x] **1.4** Create `DevToolsPanel.module.css` with grid styles, section headers, toggle button states.
- [x] **1.5** Register `<DevToolsPanel />` in `App.tsx`.
- [x] **1.6** Create `src/game/devtools.ts` with `DevToolsActions` interface and logic functions.
- [x] **1.7** Expose minimal Game internals accessor and wire `devtools.ts` into `Game`.
- [x] **1.8** Implement instant actions: Heal, God Mode (toggle), Reveal Map, Floor Jump, Kill All Visible.
- [x] **1.9** Implement render-only inspection toggles: Disable FOV, Show All Entities. Wire flags into `BaseRenderer` entity/tile draw paths behind `if (devToggles.X)` checks. Confirm save/load is unaffected.

### Phase 2: Context Menu Pickers

- [x] **2.1** In `devtools.ts`, add `buildSpawnEnemyMenuEntries()` — flat list of enemy templates from registry.
- [x] **2.2** In `devtools.ts`, add `buildSpawnItemMenuEntries()` — grouped by category → base type → compatible materials.
- [x] **2.3** In `devtools.ts`, add `buildSpawnConsumableMenuEntries()` — flat list of consumable templates.
- [x] **2.4** In `devtools.ts`, add `buildGiveItemMenuEntries()` — same hierarchy as spawn item, but onConfirm adds to inventory instead of entering targeting.
- [x] **2.5** Wire Spawn Enemy / Spawn Item / Spawn Consumable / Give Item buttons to open context menus.

### Phase 3: Targeting Integration

- [x] **3.1** Wire Spawn Enemy/Item/Consumable context menu selections to `enterTargetingMode()` with `'dev-spawn'` config.
- [x] **3.2** Wire Teleport button to `enterTargetingMode()` with `'dev-tp'` config.
- [x] **3.3** Wire Kill button to `enterTargetingMode()` with `'dev-kill'` config (validate: non-player Fighter on tile).
- [x] **3.4** Wire Inspect button to `enterTargetingMode()` with `'dev-inspect'` config (validate: any entity on tile).

### Phase 4: Input Actions & Polish

- [x] **4.1** Add inline stat editor UI (attribute dropdown + number input + Apply button) for Set Stat.
- [x] **4.2** Add inline number input for Hurt.
- [x] **4.3** Add message log feedback for all actions (e.g., "🛠️ Spawned Iron Dagger at (12, 8)").
- [x] **4.4** Disable all buttons when game state is not `'playing'`.
- [x] **4.5** Update `docs/technical/features.md` with DevTools panel entry.

## Edge Cases

- **Panel open during non-playing state**: All buttons disabled/greyed out.
  The panel can remain open (e.g., during pause menu) but nothing fires.
- **Targeting cancelled**: If the player presses Escape during a spawn
  targeting flow, `onCancel` is a no-op — nothing spawns, no state changes.
- **Context menu dismissed**: If the player clicks away from the spawn
  context menu without selecting, nothing happens (existing ContextMenu
  behavior).
- **Spawn on occupied tile**: The spawn logic places the entity on the
  tile regardless. Game logic (movement, collision) handles the rest. This
  is a dev tool — no need to validate occupancy.
- **Give item when inventory full**: Log a warning, don't add the item.
  The message log shows "🛠️ Inventory full, cannot give item."
- **God mode persistence**: God mode is a transient flag — not serialized.
  If the player saves and reloads, god mode is off. This is intentional.
- **Kill on tile with multiple entities**: Kill the first non-player
  Fighter found. If multiple enemies share a tile, the player can click
  again for the next one.
- **Panel position not saved**: Since the panel state is transient, it
  resets to default position on page reload. Acceptable for a dev tool.

## Future Extensions (out of scope)

- **Hotkey toggle**: Bind a key (e.g., `` ` `` or `F12`) to toggle the panel.
- **Search/filter**: A text input at the top of the panel to filter buttons
  or spawnable entities by name.
- **Spawn with modifiers**: Inputs for level, enchantments, or stat
  overrides when spawning entities.
- **Batch spawn**: Spawn N enemies/items at once across an area.
- **Console fallback**: Optionally re-expose `window.cheat` for scripting
  use cases that buttons can't cover.
