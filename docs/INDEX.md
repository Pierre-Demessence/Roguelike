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
- [ECS Engine](../packages/ecs/docs/README.md) — project-agnostic ECS primitives
  - [Component Store](../packages/ecs/docs/component-store.md)
  - [Event Bus](../packages/ecs/docs/event-bus.md)
  - [Query Builder](../packages/ecs/docs/query.md)
  - [Scheduler](../packages/ecs/docs/scheduler.md)
  - [Spatial Structure](../packages/ecs/docs/spatial-structure.md)
  - [Entity Templates](../packages/ecs/docs/template.md)
  - [Tick](../packages/ecs/docs/tick.md)

## Design

- [Combat & Attribute System](gamedesign/combat/README.md) — master design doc (overview, risks, flow summary)
  - [Attributes](gamedesign/combat/attributes.md) — 8 stats, modifier formula, HP/MP derivation
  - [Combat Formulas](gamedesign/combat/combat-formulas.md) — hit resolution, damage pipeline, crits, weapons, derived stats
  - [Decision Log](gamedesign/combat/decisions.md) — resolved design questions with rationale
- [Race & Class System](gamedesign/race-class.md) — race/class axes, compatibility, stat derivation
- [Material × Base Type System](gamedesign/material-system.md) — item decomposition, stat computation
- [Power Budget & Difficulty Scaling](gamedesign/power-budget.md) — unified `P` scoring, floor budgets, range-gated generation
- [Enhancement and Enchantment System](gamedesign/enhancement-enchantment-system.md) — `+N` item refinement and named magical modifiers
- [AI Behavior System](gamedesign/research/ai-behaviors.md) — architecture options, behavior catalog, creature personalities

### Research

- [Combat System Comparison](gamedesign/research/combat-system-comparison.md) — 6-game reference study
- [Gold Currency Brainstorm](gamedesign/research/gold-currency-brainstorm.md) — 7 approaches with pros/cons, selected scalar + floor entities
- [Map Generation](gamedesign/research/map-generation.md) — algorithms (BSP, CA, WFC, graph grammars), game design principles, reference games (Brogue, DCSS, Cogmind, Dead Cells)

## Roadmap

- [Architecture Roadmap](roadmap/architecture-roadmap.md) — engine/ECS improvement tiers
- [General-Purpose ECS Roadmap](roadmap/general-purpose-ecs-roadmap.md) — long-horizon engine layering
- [ECS Module Backlog](roadmap/ecs-module-backlog.md) — shipped plus deferred/speculative/declined modules with promotion triggers
- [ECS Postmortem Additions Audit](roadmap/ecs-postmortem-additions-audit.md) — verified missing additions from the example postmortems
- [Prototype Games Roadmap](roadmap/prototype-games-roadmap.md) — ladder of small games validating the engine
- [ECS Engine Public Release Strategy](roadmap/ecs-engine-public-release-strategy.md)
- [Idea Box](roadmap/IDEA-BOX.md) — brainstormed feature ideas

## Plans

- [Enhancement and Enchantment System](plans/done/enhancement-enchantment-system.md) — completed plan for `+N` equipment refinement, named enchantments, and budget-aware generation
- [Character XP and Leveling](plans/done/character-xp-leveling.md) — completed implementation checklist for XP rewards, level-up growth, UI projection, and tests
- [Audio Module](plans/done/audio-module.md) — completed plan for `@pierre/ecs/modules/audio` V1
- [Top-Down Shooter Audio Demo](plans/done/top-down-shooter-audio-demo.md) — completed plan for integrating audio provider demo clips into the shooter example
- [Render DOM Module](plans/done/render-dom-module.md) — completed plan for `@pierre/ecs/modules/render-dom` V1 extraction and validation
- [ECS Bootstrap Wave — Top 6 Modules](plans/done/ecs-bootstrap-top6-modules.md) — phased plan for save, visibility, scene-transition, PointerState viewport coordinates, input ownership split, and registry helper extraction
- [Asset Loader Module](plans/done/asset-loader-module.md) — completed plan for `@pierre/ecs/modules/asset-loader` V1 extraction and top-down-shooter migration
- [Local Pong Prototype](plans/done/local-pong-prototype.md) — completed Rung 8 implementation checklist and validation notes

## Agent

- [Agent Operational Doc](agent/README.md) — scripts, key paths, invariants
