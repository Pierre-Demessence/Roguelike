---
post_title: "3.3 Dirty Flags / Change Detection"
author1: pierre
post_slug: dirty-flags
microsoft_alias: n/a
featured_image: n/a
categories: []
tags: [ecs, architecture, performance]
ai_note: AI-assisted
summary: Per-turn change tracking in ComponentStore and TagStore so systems can skip work when nothing changed.
post_date: 2025-07-14
---

## Overview

Add per-turn dirty tracking to `ComponentStore` and `TagStore`.
Systems query `isDirty(id)` or `hasChanges()` to skip unnecessary
recomputation.

## Requirements

WHEN a component value is set or deleted,
THE SYSTEM SHALL mark that entity as dirty in the store's dirty set.

WHEN a tag is added or deleted,
THE SYSTEM SHALL mark that entity as dirty in the tag store's dirty set.

WHEN all systems have finished running for a turn,
THE SYSTEM SHALL clear all dirty sets across every registered store.

WHEN a system calls `store.isDirty(id)`,
THE SYSTEM SHALL return whether that entity was modified this turn.

WHEN a system calls `store.hasChanges()`,
THE SYSTEM SHALL return whether any entity was modified this turn.

## Subtasks

- [x] Add `dirty: Set<EntityId>` + `isDirty()` / `hasChanges()` / `clearDirty()` to `ComponentStore`
- [x] Add same to `TagStore`
- [x] Populate dirty set in `set()` / `delete()` / `add()`
- [x] Add `World.clearAllDirty()` iterating all registries
- [x] Call `clearAllDirty()` at end of turn in `Game.runSystems()`
- [x] FOV system: skip if `!positions.isDirty(playerId)`
- [x] Build + verify
- [x] Update `docs/ecs/component-store.md` with dirty flag docs
- [x] Peer review

## Design

### ComponentStore changes (~20 lines)

```ts
private readonly dirty = new Set<EntityId>();
isDirty(id: EntityId): boolean { return this.dirty.has(id); }
hasChanges(): boolean { return this.dirty.size > 0; }
clearDirty(): void { this.dirty.clear(); }
```

`set()` → `this.dirty.add(id)` after storing.
`delete()` → `this.dirty.add(id)` if deleted.
`clear()` → `this.dirty.clear()` (entire store wiped, no per-entity tracking).

### TagStore changes (~15 lines)

Same pattern with `dirty` set on `add()` / `delete()`.

### World.clearAllDirty()

Iterates `componentRegistry` and `tagRegistry`, calls `clearDirty()` on
each store.

### FOV opt-in

```ts
run(ctx) {
  if (!ctx.world.positions.isDirty(ctx.playerId)) return;
  // existing FOV logic
}
```

Render system: always runs (optimized later in 3.4 Render Layers).

### Complexity

~50 lines total across ComponentStore, TagStore, World, Game, and FOV.
