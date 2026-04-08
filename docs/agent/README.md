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

- `src/engine.ts` — Main game loop, state management
- `src/game-map.ts` — Dungeon generation
- `src/renderer.ts` — Canvas ASCII rendering
- `src/types.ts` — All shared types

## Invariants

- No enums — use `as const` objects (required by `erasableSyntaxOnly`)
- No `private` constructor parameter properties (same reason)
- Turn loop: player action → enemy AI → FOV → render
- Entities are plain objects, not classes
