---
last-updated: 2026-04-09
applicable: ["src/**"]
owner: agent
---

# Agent Operational Doc

## Purpose

Traditional roguelike game prototype — TypeScript + Canvas, zero dependencies.

## Scripts

- `npm run dev` — Vite dev server
- `npm run build` — TypeScript check + Vite build
- `npx tsc --noEmit` — Type-check only

## Key Paths

- `src/core/engine.ts` — Thin game loop scheduler (registers systems, dispatches turns)
- `src/core/world.ts` — World class (ECS component stores + tag sets)
- `src/core/entity.ts` — Entity factory functions (spawnItem, spawnEnemy, createPlayer)
- `src/config/constants.ts` — Game constants (map dims, FOV radius, tile size)
- `src/types/system.ts` — System interface, TurnContext, GameState type
- `src/systems/player-action.ts` — PlayerActionSystem
- `src/systems/ai.ts` — processAI logic + AISystem
- `src/systems/fov.ts` — Shadowcasting + FOVSystem
- `src/systems/render.ts` — RenderSystem
- `src/systems/combat.ts` is now `src/logic/combat.ts` — Combat helper (used by PlayerActionSystem and AISystem)
- `src/components/` — ECS component types (1 file = 1 component), barrel via `index.ts`
- `src/types/` — Non-component shared types (tile, actions, templates), barrel via `index.ts`
- `src/mechanics/` — Non-system game mechanics (combat, dice)
- `src/content/` — Pure data arrays (enemy/item templates)
- `src/map/game-map.ts` — Dungeon generation
- `src/rendering/renderer.ts` — Dual-mode renderer (ASCII + tiles)

## Invariants

- No enums — use `as const` objects (required by `erasableSyntaxOnly`)
- No `private` constructor parameter properties (same reason)
- Path alias: `@/` → `src/` (tsconfig.json + vite.config.ts)
- Barrel re-exports in `components/`, `types/`, `systems/`
- Formal system loop: `System` interface with `run(ctx: TurnContext)`
- Turn order: PlayerAction → AI → FOV → Render
- Engine is a thin scheduler — game logic lives in system files
- ECS: `World` owns `Map<EntityId, Component>` stores + `Set<EntityId>` tags
- Game constants in `config/constants.ts`
- Content files contain only pure arrays; spawn logic in `core/entity.ts`
- Import components from `@/components` (barrel), not individual files
