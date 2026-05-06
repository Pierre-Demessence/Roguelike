# Documentation Index

## Guides

- [Sprite Pack Authoring](guides/sprite-pack-authoring.md) — how to write sprite pack JSON (autotile, transform refs, families, 9-tile mapping)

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
- [Population System](technical/population.md) — Layer 5 populator architecture, theme tables, PlacementContext, determinism
- ECS Engine — project-agnostic ECS primitives now live in a sibling repo: [Entity-Cornponent-System-Engine](https://github.com/Pierre-Demessence/Entity-Cornponent-System-Engine)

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
- [Encounter Power Budget](gamedesign/research/encounter-power-budget.md) — per-encounter parity model, replacing Layer 5's resource-attrition budget
- [Gold Currency Brainstorm](gamedesign/research/gold-currency-brainstorm.md) — 7 approaches with pros/cons, selected scalar + floor entities
- [Map Generation](gamedesign/research/map-generation.md) — algorithms (BSP, CA, WFC, graph grammars), game design principles, reference games (Brogue, DCSS, Cogmind, Dead Cells)
- [Map Generation Architecture](gamedesign/research/map-generation-architecture.md) — companion to the algorithm doc; data layers (sprite/tile/role/theme/population), depth scaling, theme bindings
- [Map Generation Pipeline](gamedesign/research/map-generation-pipeline.md) — step composition model (paint-fresh / overlay / carve / stamp), ordering invariants, algorithm catalog with contracts
- [Material Compatibility Taxonomy](gamedesign/research/material-compatibility-taxonomy.md) — selected tag-based material compatibility rationale

## Roadmap

- [Architecture Roadmap](roadmap/architecture-roadmap.md) — engine/ECS improvement tiers
- [General-Purpose ECS Roadmap](roadmap/general-purpose-ecs-roadmap.md) — long-horizon engine layering
- [ECS Module Backlog](roadmap/ecs-module-backlog.md) — shipped plus deferred/speculative/declined modules with promotion triggers
- [ECS Postmortem Additions Audit](roadmap/ecs-postmortem-additions-audit.md) — verified missing additions from the example postmortems
- [Prototype Games Roadmap](roadmap/prototype-games-roadmap.md) — ladder of small games validating the engine
- [ECS Engine Public Release Strategy](archived/ecs-engine-public-release-strategy.md) — archived; superseded by the actual extraction
- [Idea Box](roadmap/IDEA-BOX.md) — brainstormed feature ideas

## Plans

Active plans are in [docs/plans/](plans/) and completed plans are in [docs/plans/done/](plans/done/).

Active multi-plan epics:

- [Map generation 5-layer migration](plans/map-generation-overview.md) — overview + dependency graph for the L1–L5 plans

## Agent

- [Agent Operational Doc](agent/README.md) — scripts, key paths, invariants
