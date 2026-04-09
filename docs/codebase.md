# Codebase

## Structure

```
src/
├── components/              # ECS component types (1 file = 1 component)
│   ├── ai.ts                — AI component (basic, confused)
│   ├── entity.ts            — Entity composite interface
│   ├── equipment.ts         — EquipmentSlot, WeaponStats, ArmorStats, Equippable
│   ├── fighter.ts           — Attributes (STR/DEX/INT), Fighter component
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
├── engine.ts                — Game engine, turn loop, state orchestrator
├── entity.ts                — Entity creation, spawn, and query functions
├── dice.ts                  — Dice utilities (rollDice, roll1d20, attributeModifier)
├── main.ts                  — Entry point, canvas setup
└── style.css                — Minimal page styling
```

## Conventions

- `as const` objects instead of enums (required by `erasableSyntaxOnly`)
- ECS-aligned folder structure: `components/` for types, domain folders for logic
- Barrel re-exports (`index.ts`) in `components/` and `types/` for clean imports
- Data files contain only pure arrays, spawn logic lives in `entity.ts`
- Entities are plain objects conforming to the `Entity` interface
- Turn-based loop: player action → enemy turns → FOV update → render
