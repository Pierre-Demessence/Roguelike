# Codebase

## Structure

```
src/
├── core/                    # Engine foundation (orchestrator + ECS data)
│   ├── engine.ts            — Game loop, state machine (menu/playing/paused/dead), UIManager orchestration
│   ├── world.ts             — World class (ECS component stores + tag sets + EventBus)
│   ├── entity.ts            — Entity factory functions (spawnItem, spawnEnemy, createPlayer)
│   └── event-bus.ts         — Generic EventBus (queue-and-flush, typed handlers)
├── components/              # ECS component types (1 file = 1 component)
│   ├── ai.ts                — AI component (basic, confused)
│   ├── equipment.ts         — EquipmentSlot, WeaponStats, ArmorStats, Equippable
│   ├── fighter.ts           — Attributes (STR/DEX/INT), Fighter component
│   ├── inventory.ts         — Inventory (items list), Equipment (slot map)
│   ├── item.ts              — ItemComponent, ItemEffect
│   ├── position.ts          — EntityId, Position
│   ├── renderable.ts        — Renderable, RenderOrder
│   └── index.ts             — Barrel re-export for all components
├── types/                   # Non-component shared types
│   ├── actions.ts           — ActionType union (move, wait, pickup, etc.)
│   ├── events.ts            — GameEvent discriminated union (7 event interfaces)
│   ├── system.ts            — System interface, TurnContext, GameState type
│   ├── templates.ts         — ItemTemplate, EnemyTemplate for data-driven spawning
│   ├── tile.ts              — Tile, TileType
│   └── index.ts             — Barrel re-export for all shared types
├── config/                  # Game constants and tuning parameters
│   └── constants.ts         — Map dimensions, room counts, FOV radius, tile size
├── systems/                 # Game systems (turn-loop participants)
│   ├── player-action.ts     — PlayerActionSystem (move, attack, pickup, use, descend)
│   ├── ai.ts                — processAI logic + AISystem
│   ├── fov.ts               — Recursive shadowcasting + FOVSystem
│   ├── render.ts            — RenderSystem (delegates to renderer)
│   ├── combat-log-listener.ts — Event→MessageLog bridge (combat messages)
│   └── index.ts             — Barrel re-export for all systems
├── mechanics/               # Non-system game mechanics (shared helpers)
│   ├── combat.ts            — Dice-based melee attack resolution, combat stats
│   └── dice.ts              — Dice utilities (rollDice, roll1d20, attributeModifier)
├── map/                     # Map layer
│   └── game-map.ts          — GameMap class, dungeon generation
├── rendering/               # Display layer
│   ├── base-renderer.ts     — Abstract base (shared: viewport, HUD, log, canvas sizing)
│   ├── ascii-renderer.ts    — ASCII/glyph rendering (Template Method subclass)
│   ├── tile-renderer.ts     — Sprite/tile rendering (Template Method subclass)
│   ├── tiles.ts             — Programmatic sprite generation (13 sprites)
│   └── index.ts             — Barrel re-export
├── ui/                      # User interface
│   ├── ui-screen.ts         — UIScreen interface (id, getElement, onShow/onHide lifecycle)
│   ├── ui-manager.ts        — UIManager (screen registry, push/pop/replace stack navigation)
│   ├── screens/             — Concrete screen implementations
│   │   ├── main-menu.ts     — MainMenuScreen (New Game, Settings buttons)
│   │   ├── pause-menu.ts    — PauseMenuScreen (Resume, Settings, Quit buttons)
│   │   ├── settings.ts      — SettingsScreen (renderer toggle, localStorage persistence)
│   │   └── death-screen.ts  — DeathScreen (depth + kills stats display)
│   ├── input.ts             — Keyboard → action mapping
│   └── message-log.ts       — Colored, stacking message log
├── content/                 # Pure data arrays (no logic)
│   ├── enemies.ts           — ENEMY_TEMPLATES array
│   └── items.ts             — ITEM_TEMPLATES, EQUIPMENT_TEMPLATES arrays
├── main.ts                  — Entry point, canvas setup
└── style.css                — Page styling + overlay/menu CSS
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
- Content files contain only pure arrays; spawn logic lives in `core/entity.ts`
