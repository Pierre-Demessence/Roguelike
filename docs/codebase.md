# Codebase

## Structure

```
src/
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
│   ├── render-mode.ts       — RenderMode ('ascii' | 'tiles')
│   ├── templates.ts         — ItemTemplate, EnemyTemplate for data-driven spawning
│   ├── tile.ts              — Tile, TileType
│   └── index.ts             — Barrel re-export for all shared types
├── systems/                 # Game systems (logic)
│   ├── ai.ts                — Monster AI (chase behavior)
│   ├── combat.ts            — Dice-based melee attack resolution
│   └── fov.ts               — Recursive shadowcasting FOV
├── map/                     # Map layer
│   └── game-map.ts          — GameMap class, dungeon generation
├── rendering/               # Display layer
│   ├── renderer.ts          — Dual-mode renderer (ASCII + tiles), 2-line HUD
│   └── tiles.ts             — Programmatic sprite generation (13 sprites)
├── ui/                      # User interface
│   ├── input.ts             — Keyboard → action mapping
│   └── message-log.ts       — Colored, stacking message log
├── data/                    # Pure data arrays (no logic)
│   ├── enemies.ts           — ENEMY_TEMPLATES array
│   └── items.ts             — ITEM_TEMPLATES, EQUIPMENT_TEMPLATES arrays
├── world.ts                 — World class (ECS component stores + tag sets)
├── engine.ts                — Game engine, turn loop, state orchestrator
├── entity.ts                — Entity factory functions (spawnItem, spawnEnemy, createPlayer)
├── dice.ts                  — Dice utilities (rollDice, roll1d20, attributeModifier)
├── main.ts                  — Entry point, canvas setup
└── style.css                — Minimal page styling
```

## Conventions

- `as const` objects instead of enums (required by `erasableSyntaxOnly`)
- ECS-aligned folder structure: `components/` for types, domain folders for logic
- Barrel re-exports (`index.ts`) in `components/` and `types/` for clean imports
- Data files contain only pure arrays, spawn logic lives in `entity.ts`
- ECS: `World` class owns `Map<EntityId, Component>` stores and `Set<EntityId>` tags
- Systems are functions that take `World` + context; no system owns data
- Turn-based loop: player action → enemy turns → FOV update → render
