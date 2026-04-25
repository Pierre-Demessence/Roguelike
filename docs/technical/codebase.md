# Codebase

## Structure

```text
packages/
└── ecs/                     # @pierre/ecs — project-agnostic ECS primitives (no game imports; ESLint-enforced)
    ├── package.json         — exports: barrel + per-primitive subpaths
    ├── README.md            — public-facing engine overview
    ├── LICENSE              — MIT
    ├── docs/                — per-primitive deep-dive docs (moved from docs/technical/ecs/)
    └── src/
        ├── index.ts             — barrel re-exporting the public API
        ├── component-store.ts   — ComponentDef<T>, TagDef, ComponentStore<T>, TagStore abstractions
        ├── entity-id.ts         — EntityId type definition
        ├── event-bus.ts         — Generic EventBus<TEvent> (priorities, stopPropagation, nested flush with depth limit)
        ├── event-bus.test.ts    — EventBus tests (priorities, consumption, nested flush, edge cases)
        ├── spatial.ts           — SpatialIndex: hash grid for O(1) position lookups (getAt, getInRect)
        ├── query.ts             — QueryBuilder: fluent typed entity queries with tag filters (without/withTag)
        ├── scheduler.ts         — Scheduler: DAG-based system ordering with topological sort
        ├── template.ts          — EntityTemplate interface: declarative { name, components, tags }
        ├── world.ts             — EcsWorld: generic entity/component/tag registry + query + spawn + serialize + opt-in spatial
        ├── world.test.ts        — EcsWorld tests (registration, spawn, query, spatial hooks, round-trip)
        └── validation.ts        — Pure data validation helpers (asObject, asArray, asNumber, asString, asBoolean)

src/
├── game/                    # Game-specific orchestration (depends on @pierre/ecs + components/)
│   ├── game.ts              — Game class: loop, state machine (menu/playing/paused/dead), signal-based UI bridge
│   ├── world.ts             — World class: game-specific subclass of EcsWorld (registers components/tags, blocker/item helpers, transferPlayer, GameEvent bus)
│   ├── world.test.ts        — World class tests (spawn, query, spatial, dirty flags)
│   ├── entity.ts            — Entity factory functions (spawnItem, spawnEnemy, createPlayer)
│   └── combat-log-listener.ts — Event→MessageLog bridge (combat, loot, discovery messages with categories + importance + detail)
├── components/              # ECS component types (1 file = 1 component + ComponentDef + serialization)
│   ├── ai.ts                — AI component (basic, confused; canMove/canAttack behavior flags) + AIDef
│   ├── equipment.ts         — EquipmentSlot, WeaponStats, ArmorStats, Equippable + EquippableDef
│   ├── fighter.ts           — Attributes (STR/DEX/INT/CON/AGI/WIL/PER/LCK), Fighter component (level/xp/stat-growth carry) + FighterDef
│   ├── inventory.ts         — Inventory (items list) + InventoryDef, Equipment (slot map) + EquipmentDef
│   ├── item-info.ts         — ItemInfo (category, description) + ItemInfoDef — universal item marker
│   ├── item-effect.ts       — UsableItem, ItemEffect + UsableItemDef — consumable use-effects
│   ├── position.ts          — EntityId, Position + PositionDef
│   ├── renderable.ts        — Renderable, RenderOrder + RenderableDef
│   ├── tags.ts              — Tag definitions (PlayerTag, BlockerTag, DeadTag)
│   └── index.ts             — Barrel re-export for all components and defs
├── types/                   # Non-component shared types
│   ├── actions.ts           — ActionType union (move, wait, pickup, etc.)
│   ├── class.ts             — GameClass interface
│   ├── events.ts            — GameEvent discriminated union (combat, loot, dungeon-level, XP, and level-up event interfaces)
│   ├── item-tags.ts         — canonical item/material compatibility tags and display labels
│   ├── material.ts          — BaseType, Material, ItemCategory interfaces; isMaterialCompatible, effectiveItemTags, computeDisplayName
│   ├── race.ts              — Race, ClassRestriction interfaces; isClassAllowed, requiresClass, getValidClassIds
│   ├── system.ts            — System interface, TurnContext, GameState type
│   ├── targeting.ts         — TargetingConfig, TargetValidity, AoE shape re-exports
│   ├── tile.ts              — Tile, TileType
│   └── index.ts             — Barrel re-export for all shared types
├── config/                  # Game constants and tuning parameters
│   └── constants.ts         — Map dimensions, room counts, FOV radius, tile size
├── systems/                 # ECS systems (turn-loop participants implementing System interface)
│   ├── player-action.ts     — PlayerActionSystem (move, attack, pickup, use, descend)
│   ├── ai.ts                — processAI logic + AISystem
│   ├── fov.ts               — Grid-based module FOV adapter + FOVSystem
│   ├── render.ts            — RenderSystem (delegates to renderer)
│   └── index.ts             — Barrel re-export for all systems
├── persistence/             # Save/load serialization and slot management
│   ├── save-load.ts         — Save format types (SaveBlob, SavedWorldData, etc.) + parse/validate helpers
│   ├── save-slots.ts        — SaveStorage-backed slot CRUD (saveToSlot, loadFromSlot, listSlots, deleteSlot)
│   ├── settings.ts          — Consolidated settings: SessionSettings/GlobalPreferences types, collect/apply session, migration, global prefs load/save
│   └── index.ts             — Barrel re-export
├── mechanics/               # Non-system game mechanics (shared helpers)
│   ├── aoe.ts               — AoE shape computation: single, radius, cone, line, cross, square + computeAffectedTiles dispatcher
│   ├── aoe.test.ts          — AoE shape tests (all shapes, bounds clamping, edge cases)
│   ├── combat.ts            — Dice-based melee attack resolution, combat stats
│   ├── combat.test.ts       — Combat math tests (attributeModifier, computeCombatStats, meleeAttack)
│   ├── dice.ts              — Dice utilities (rollDice, roll1d20, attributeModifier)
│   ├── progression.ts       — XP rewards, thresholds, level-up stat growth (explicit + weighted fallback)
│   ├── progression.test.ts  — Progression tests (XP math, weighted/exact growth, kill XP flow)
│   └── line.test.ts         — Integration tests for grid-based module Bresenham/LOS behavior against GameMap
├── map/                     # Map layer
│   ├── game-map.ts          — GameMap class, dungeon generation
│   └── test-room.ts         — generateTestRoom(): single open room for sandbox mode
├── rendering/               # Display layer
│   ├── base-renderer.ts     — Abstract base (shared: viewport, message log, canvas sizing)
│   ├── ascii-renderer.ts    — ASCII/glyph rendering (Template Method subclass)
│   ├── tile-renderer.ts     — Sprite/tile rendering (Template Method subclass)
│   ├── tiles.ts             — Programmatic sprite generation (13 sprites)
│   ├── sprite-urls.ts       — Lazy-init sprite data URL cache (toDataURL) for Preact <img> icons
│   └── index.ts             — Barrel re-export
├── ui/                      # User interface (Preact + @preact/signals)
│   ├── store.ts             — Signal store: screenStack, gameState, rendererType, deathData, playerStatus, logMessages, logFilters, logSearchQuery, logViewMode, filteredLogMessages, targetingState, targetingTrajectory, targetingAoETiles, navigation helpers
│   ├── App.tsx              — Root Preact component (screen routing + floating panels + HUD)
│   ├── UIContext.tsx         — EngineActions interface + Preact context (onNewGame, onResume, onQuit, onSetRenderer, getMap)
│   ├── targeting.ts         — Targeting controller: enterTargetingMode, cancelTargeting, confirmTarget, updateTargetingHover, validateTarget
│   ├── targeting.test.ts    — Targeting controller tests (validation chain, confirm/cancel, hover updates)
│   ├── panel-manager.ts     — Floating panel state management: PanelId, PanelState, signals, CRUD, viewport clamping
│   ├── panel-keys.ts        — Keyboard shortcuts for panel toggles (c/e/i/l/m), separate from game input
│   ├── snap.ts              — Edge-snapping utility: computeSnap() checks viewport + other panel edges with hysteresis
│   ├── components/          — Reusable UI components
│   │   ├── FloatingPanel.tsx — Generic drag/resize/collapse/close wrapper with opacity, edge snap
│   │   ├── HudStrip.tsx      — Always-visible compact HP/MP/Depth bar (fixed bottom)
│   │   └── equipment-grid.tsx — Shared EquipmentGrid, EquipCell, ItemIcon, DnD helpers (used by CharacterPanel + InventoryPanel)
│   ├── panels/              — Floating panel content components
│   │   ├── CharacterPanel.tsx — Equipment grid + stats (HP/MP text, attributes, AC/EV, depth)
│   │   ├── encyclopedia/     — Read-only knowledge browser (Encyclopedia panel)
│   │   │   ├── EncyclopediaPanel.tsx — Main panel orchestrator: tab bar + routing
│   │   │   ├── shared.tsx    — Shared components (EntitySprite, StatRow, Swatch, EquipmentEntry, CombinedItemStats, stat blocks), nav signal, constants
│   │   │   ├── RacesTab.tsx  — Races list + detail (vitals, attributes, class combos)
│   │   │   ├── ClassesTab.tsx — Classes list + detail (starting equipment, race compat)
│   │   │   ├── ItemsTab.tsx  — Items list + detail (base stats, material combos)
│   │   │   ├── MaterialsTab.tsx — Materials list + detail (modifiers, item combos)
│   │   │   ├── ConsumablesTab.tsx — Consumables flat list
│   │   │   └── EncyclopediaPanel.module.css — Scoped styles
│   │   ├── InventoryPanel.tsx — Flex-wrap backpack items, HTML5 DnD, cross-panel drag to CharacterPanel
│   │   └── MessageLogPanel.tsx — Enhanced log: category filters, search, compact/detailed modes, turn separators, expandable detail, importance styling, clipboard export
│   ├── screens/             — Preact screen components (modal overlays via screen stack, z-index 10+)
│   │   ├── MainMenu.tsx     — Main menu (ASCII title, New Game, Settings)
│   │   ├── PauseMenu.tsx    — Pause overlay (Resume, Settings, Quit)
│   │   ├── Settings.tsx     — Context-aware settings: per-save settings (renderer, reset layout) shown only in-game; global preferences on main menu
│   │   └── DeathScreen.tsx  — Death summary (depth + kills from deathData signal)
│   ├── input.ts             — Keyboard → action mapping (arrow keys only)
│   └── message-log.ts       — Message log data model: categorized messages (7 categories), importance levels, turn tracking, optional detail text
├── content/                 # Data-driven content definitions
│   ├── base-types.ts        — BASE_TYPES: 22 base type definitions (weapons, armor, shields, accessories)
│   ├── builders.ts          — Builder functions (creature, player, consumable, weapon, armor, shield, materialItem); deriveMaxHp/Mp from race data
│   ├── builders.test.ts     — Builder and HP/MP derivation tests
│   ├── classes.ts           — Class data only (Warrior, Rogue, Mage)
│   ├── enemies.ts           — ENEMY_TEMPLATES (test dummies) using creature() builder
│   ├── items.ts             — ITEM_TEMPLATES (consumables only; equipment generated via materialItem())
│   ├── loader.ts            — Centralized content registration: imports all data, registers with registry, HMR
│   ├── material.test.ts     — Material system tests (registry, compatibility, materialItem builder)
│   ├── materials.ts         — MATERIALS: 24 tag-compatible material definitions
│   ├── player.ts            — PLAYER_TEMPLATE (human warrior via player builder)
│   ├── races.ts             — Race data only (Human, Dwarf, Elf, Orc, Troll, Construct)
│   ├── races.test.ts        — Race data, compatibility matrix, and class restriction tests
│   └── registry.ts          — Content registry (enemies, items, player, races, classes, base types, materials); lookup functions
├── test/                    # Shared test infrastructure
│   ├── helpers.ts           — Test utilities: EntityBuilder, createTestMap, createMockRenderer, createTestContext
│   └── setup.ts             — Vitest setup: registers race/class content before all tests
├── main.tsx                 — Entry point, canvas setup, Preact mount
└── style.css                — Page styling, overlay/menu CSS, status panel CSS
```

## Conventions

- `as const` objects instead of enums (required by `erasableSyntaxOnly`)
- Path alias: `@/` → `src/` (configured in tsconfig.json + vite.config.ts)
- Barrel re-exports (`index.ts`) in `components/`, `types/`, and `systems/`
- ECS: `World` class owns `Map<EntityId, Component>` stores, `Set<EntityId>` tags, and `EventBus`
- Formal system loop: `System` interface with `run(ctx: TurnContext)`; engine is thin scheduler
- Turn order: PlayerAction → AI → FOV → Render (system registration order)
- Event bus: queue-and-flush pattern — systems emit events during turn, engine flushes after all systems run
- Combat decoupled from MessageLog: combat.ts emits events, combat-log-listener.ts formats messages
- Game constants centralized in `config/constants.ts`
- Content files contain only pure arrays; spawn logic lives in `game/entity.ts`
- Content registration is centralized in `content/loader.ts`; content files export data, never self-register
