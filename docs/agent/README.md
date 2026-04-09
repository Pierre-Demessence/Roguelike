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
- `src/engine.ts` — Main game loop, state orchestrator
- `src/components/` — ECS component types (1 file = 1 component), barrel via `index.ts`
- `src/types/` — Non-component shared types (tile, actions, templates), barrel via `index.ts`
- `src/systems/` — Game systems: combat, AI, FOV
- `src/map/game-map.ts` — Dungeon generation
- `src/rendering/renderer.ts` — Dual-mode renderer (ASCII + tiles)
- `src/data/` — Pure data arrays (enemy/item templates)
- `src/entity.ts` — Entity factory functions (spawnItem, spawnEnemy, createPlayer)

## Invariants

- No enums — use `as const` objects (required by `erasableSyntaxOnly`)
- No `private` constructor parameter properties (same reason)
- Turn loop: player action → enemy AI → FOV → render
- ECS: `World` owns `Map<EntityId, Component>` stores + `Set<EntityId>` tags
- Systems are functions taking `World` + context; no system owns entity data
- Data files contain only pure arrays; spawn logic in `entity.ts`
- Import components from `../components` (barrel), not individual files
