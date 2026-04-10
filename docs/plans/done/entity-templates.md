---
post_title: "2.2 Entity Templates / Prefab System"
author1: pierre
post_slug: entity-templates
microsoft_alias: n/a
featured_image: n/a
categories: []
tags: [ecs, architecture]
ai_note: AI-assisted
summary: Generic declarative entity templates with World.spawn() to replace manual factory functions.
post_date: 2025-07-14
---

## Overview

Replace manual factory functions (`spawnItem`, `spawnEnemy`, `createPlayer`)
with a generic `EntityTemplate` type and `World.spawn(template, overrides?)`.

## Requirements

WHEN an entity template is provided to `World.spawn()`,
THE SYSTEM SHALL create a new entity, populate all declared components,
and add all declared tags.

WHEN a template includes a component whose `ComponentDef` is registered,
THE SYSTEM SHALL resolve the store by name and call `store.set()`.

WHEN a template includes a tag whose `TagDef` is registered,
THE SYSTEM SHALL resolve the tag store and call `store.add()`.

WHEN a template references an unregistered component or tag name,
THE SYSTEM SHALL throw an error in dev mode.

WHEN overrides are passed alongside a template,
THE SYSTEM SHALL shallow-merge overrides into the template's component
data before populating stores.

## Design

### EntityTemplate (in `src/ecs/template.ts`)

```ts
interface EntityTemplate {
  name: string;
  components?: Record<string, unknown>;
  tags?: string[];
}
```

Engine-agnostic: lives in `src/ecs/`. No knowledge of specific
component types — purely works via the `storeByName` and `tagByName`
maps in World.

### World changes

- Add `tagByName: Map<string, TagStore>` alongside `storeByName`
  (populated in `registerTag()`)
- Add `spawn(template, overrides?)` method

### Builder functions (in `src/content/builders.ts`)

Designer-friendly helpers that accept high-level input and return
`EntityTemplate`:

- `enemy(input)` — computes maxHp from attributes, builds fighter data
- `consumable(input)` — wraps item effect
- `weapon(input)` / `armor(input)` — builds equippable data

### Migration

- `spawnItem()` / `spawnEnemy()` simplified to call `world.spawn()`
  with position override
- `createPlayer()` builds template inline and calls `world.spawn()`
- `EnemyTemplate` / `ItemTemplate` types replaced by builder input types
- Content files use builder functions

## Subtasks

- [x] Add `tagByName` map to World
- [x] Create `src/ecs/template.ts` with `EntityTemplate` interface
- [x] Add `World.spawn()` method
- [x] Create builder functions in `src/content/builders.ts`
- [x] Migrate `content/enemies.ts` to use builders
- [x] Migrate `content/items.ts` to use builders
- [x] Simplify `src/game/entity.ts` to use `world.spawn()`
- [x] Remove old `EnemyTemplate` / `ItemTemplate` types
- [x] Build + verify
- [x] Create `docs/ecs/template.md`
- [x] Peer review
