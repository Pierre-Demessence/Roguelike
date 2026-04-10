# Component Validation (Architecture Roadmap 2.1)

> Dev-mode assertions that required components exist when setting a component on an entity.

## Problem

- Nothing prevents creating a Fighter without a Position, or an AI without a Renderable
- Bugs surface at runtime, not creation time
- No declarative way to express component dependencies

## Design

- `ComponentDef<T>` gains optional `requires?: readonly string[]` (names of required component defs)
- `ComponentStore<T>` gains optional `onValidate?: (id: EntityId) => void` callback
- `World.registerComponent()` wires up `onValidate` in dev-mode only (`import.meta.env.DEV`)
- Validation warns to console (doesn't throw) — entity factories may set components in any order
- In production builds, Vite dead-code-eliminates the validation wiring entirely

## Component Requirements

- AIDef: requires `['position', 'fighter']`
- FighterDef: requires `['position', 'renderable']`

## Tasks

- [x] Add `requires?` to ComponentDef, `onValidate?` to ComponentStore
- [x] Wire validation in World.registerComponent() (dev-mode only)
- [x] Add requires to AIDef and FighterDef
- [x] Update docs + verify build
- [x] Peer review
