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

- `src/world.ts` — World class (ECS component stores + tag sets)
- `src/engine.ts` — Thin game loop scheduler (registers systems, dispatches turns)
- `src/types/system.ts` — System interface, TurnContext, GameState type
- `src/systems/player-action.ts` — PlayerActionSystem
- `src/systems/ai.ts` — processAI logic + AISystem
- `src/systems/fov.ts` — Shadowcasting + FOVSystem
- `src/systems/render.ts` — RenderSystem
- `src/systems/combat.ts` is now `src/logic/combat.ts` — Combat helper (used by PlayerActionSystem and AISystem)
- `src/components/` — ECS component types (1 file = 1 component), barrel via `index.ts`
- `src/types/` — Non-component shared types (tile, actions, templates), barrel via `index.ts`
- `src/map/game-map.ts` — Dungeon generation
- `src/rendering/renderer.ts` — Dual-mode renderer (ASCII + tiles)
- `src/data/` — Pure data arrays (enemy/item templates)
- `src/entity.ts` — Entity factory functions (spawnItem, spawnEnemy, createPlayer)

## Invariants

- No enums — use `as const` objects (required by `erasableSyntaxOnly`)
- No `private` constructor parameter properties (same reason)
- Formal system loop: `System` interface with `run(ctx: TurnContext)`
- Turn order: PlayerAction → AI → FOV → Render
- Engine is a thin scheduler — game logic lives in system files
- ECS: `World` owns `Map<EntityId, Component>` stores + `Set<EntityId>` tags
- Data files contain only pure arrays; spawn logic in `entity.ts`
- Import components from `../components` (barrel), not individual files
