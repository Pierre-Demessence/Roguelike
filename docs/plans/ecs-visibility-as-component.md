---
title: Visibility as a Component (B9)
created: 2026-04-20
status: deferred
priority: low
tags: [ecs, fov, rendering, design-decision, deferred]
related:
  - docs/plans/done/ecs-engine-audit.md
  - docs/technical/systems.md
---

# Visibility as a Component (B9) — deferred

Original audit entry: [ecs-engine-audit.md §B9](done/ecs-engine-audit.md#b9-visibility-as-a-component-design-decision).

## Problem

Today the FOV system writes visibility directly onto the map structure:

```
map.tiles[y][x].visible = true;
map.tiles[y][x].explored ||= true;
```

This couples FOV to the tile grid and to a single perceiver (the player).
Visibility is effectively a per-entity property hiding inside the map —
there's no way to ask "which tiles does this NPC see?" without either a
second global map pass or bolt-on per-entity bitmaps.

## Proposed Solution

Extract visibility into a `Vision` component on the perceiver:

```ts
interface Vision {
  range: number;               // already on Fighter today
  visible: Uint8Array;         // bitset keyed by tile index (width * y + x)
  explored: Uint8Array;        // same, persisted
  dirty: boolean;              // set by movement, cleared by FOV system
}
```

FOV becomes a real component-writing system: iterate entities with
`Vision`, recompute their bitset from their current position. Rendering
reads `player.vision.visible` / `.explored`; previous tile-flag reads
become bitset lookups.

Affects:

- `src/systems/fov.ts` — rewrite to iterate Vision-bearing entities.
- `src/rendering/*` — fetch visibility from player component, not tile.
- `src/map/game-map.ts` — drop `.visible` / `.explored` from `Tile`.
- `src/persistence/*` — save format change (exploration state moves from map
  to component).
- Migration needed for existing saves.

Estimated ~300 lines + rendering changes + save migration.

## Unlocks

- **Per-entity FOV**: pets and allied NPCs that see independently.
- **Security cameras / scry items**: each spawn a `Vision` entity at an
  arbitrary position.
- **Character-scoped exploration**: party members with different memory of
  the dungeon.
- **Shared vision groups**: factions that pool visibility.
- Cleaner ECS purity: map stays structural, dynamic per-observer state
  lives where it belongs — on entities.

## Why Deferred

The audit flagged this as **controversial — not a clear win**. Reasons:

1. **No current gameplay need.** The roguelike has one perceiver (player);
   the bolted-on tile flags work fine for that case.
2. **Significant churn for FOV, rendering, saves, and migrations** — cost
   is Long-effort (~300 lines), reward is future features not on the
   roadmap.
3. **Bitset-on-component design is not obviously right.** Alternatives
   exist: a global `Map<EntityId, VisibilityState>` resource, a shared
   `VisibilityGrid` per faction, a quadtree for large maps. Locking in
   before a driver picks would likely require rework.
4. **Save-format change** is irreversible cost; smarter to postpone until
   the need is concrete.

## Trigger Conditions (reopen this plan when any are true)

- Companion / ally / pet systems are scoped and need independent FOV.
- Stealth / detection mechanic that requires per-enemy vision cones.
- Security-camera / scry-spell / remote-viewing gameplay feature.
- A second genre prototype (real-time stealth, tactics) needs multi-entity
  visibility out of the box.

## Related

- [docs/plans/done/ecs-engine-audit.md](done/ecs-engine-audit.md) — original entry (§B9).
- [docs/technical/systems.md](../technical/systems.md) — current FOV system doc.
