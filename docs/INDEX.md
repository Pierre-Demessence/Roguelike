# Documentation Index

## Technical

- [Architecture](technical/architecture.md) — game architecture overview & combat interfaces
  - [World, Entities & Factories](technical/world.md) — World class, stores, entity lifecycle, builders
  - [Systems, Events & Turn Flow](technical/systems.md) — system interface, scheduler, event bus, turn flow
  - [Rendering & UI](technical/rendering.md) — renderer hierarchy, toggle, floating panel system
- [Codebase](technical/codebase.md) — directory tree, naming conventions
- [Tech Stack](technical/tech-stack.md) — languages, runtimes, versions
- [Features](technical/features.md) — implemented feature list
- [Save and Load](technical/save-load.md) — persistence system
- [Pathfinding & Auto-Pathing](technical/pathfinding.md) — A\* algorithm, auto-path controller, interrupt conditions
- [ECS Engine](technical/ecs/README.md) — project-agnostic ECS primitives
  - [Component Store](technical/ecs/component-store.md)
  - [Event Bus](technical/ecs/event-bus.md)
  - [Query Builder](technical/ecs/query.md)
  - [Scheduler](technical/ecs/scheduler.md)
  - [Spatial Index](technical/ecs/spatial-index.md)
  - [Entity Templates](technical/ecs/template.md)

## Design

- [Combat & Attribute System](design/combat/README.md) — master design doc (overview, risks, flow summary)
  - [Attributes](design/combat/attributes.md) — 8 stats, modifier formula, HP/MP derivation
  - [Combat Formulas](design/combat/combat-formulas.md) — hit resolution, damage pipeline, crits, weapons, derived stats
  - [Decision Log](design/combat/decisions.md) — resolved design questions with rationale
- [Race & Class System](design/race-class.md) — race/class axes, compatibility, stat derivation
- [Material × Base Type System](design/material-system.md) — item decomposition, stat computation
- [AI Behavior System](design/research/ai-behaviors.md) — architecture options, behavior catalog, creature personalities

### Research

- [Combat System Comparison](design/research/combat-system-comparison.md) — 6-game reference study
- [Gold Currency Brainstorm](gamedesign/research/gold-currency-brainstorm.md) — 7 approaches with pros/cons, selected scalar + floor entities
- [Map Generation](gamedesign/research/map-generation.md) — algorithms (BSP, CA, WFC, graph grammars), game design principles, reference games (Brogue, DCSS, Cogmind, Dead Cells)

## Roadmap

- [Architecture Roadmap](roadmap/architecture-roadmap.md) — engine/ECS improvement tiers
- [General-Purpose ECS Roadmap](roadmap/general-purpose-ecs-roadmap.md) — long-horizon engine layering
- [Prototype Games Roadmap](roadmap/prototype-games-roadmap.md) — ladder of small games validating the engine
- [ECS Engine Public Release Strategy](roadmap/ecs-engine-public-release-strategy.md)
- [Idea Box](roadmap/IDEA-BOX.md) — brainstormed feature ideas

## Agent

- [Agent Operational Doc](agent/README.md) — scripts, key paths, invariants

## Plans

Active feature plans (completed plans move to `plans/done/`):

- [Cheat Console](plans/cheat-console.md)
- [ECS Purity Audit](plans/ecs-purity-audit.md)
- [Gold System](plans/done/gold-system.md) — ✅ complete
- [External Sprites](plans/external-sprites.md)
- [Keybinding System](plans/keybinding-system.md)
- [Permadeath & Save Modes](plans/permadeath-save-modes.md)
- [Sturdy Saves](plans/sturdy-saves.md)
- [Tile & Terrain Evolution](plans/tile-terrain-evolution.md)
- [Throw Items](plans/done/throw-items.md) — ✅ complete
