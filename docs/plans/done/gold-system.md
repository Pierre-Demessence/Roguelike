# Gold System (Approach A — Scalar + Floor Entities)

> **Status**: Complete
> **Date**: 2025-04-15
> **Brainstorm**: [gold-currency-brainstorm.md](../gamedesign/research/gold-currency-brainstorm.md)

## Requirements (EARS)

- WHEN an entity with a `Fighter` component is created, THE SYSTEM SHALL initialize its `gold` field to `0`.
- WHEN a player walks onto a tile containing a `GoldDrop` entity and issues a `pickup` action, THE SYSTEM SHALL add the gold amount to the player's `fighter.gold`, destroy the floor entity, and emit a `GoldPickedUp` event.
- WHEN an enemy with `fighter.gold > 0` dies, THE SYSTEM SHALL spawn a `GoldDrop` entity at the death position with the enemy's gold amount.
- WHILE the game is running, THE SYSTEM SHALL display the player's gold total in the HUD strip.
- WHEN saving/loading, THE SYSTEM SHALL persist `fighter.gold` and `GoldDrop` components.
- WHEN the player descends to a new level, THE SYSTEM SHALL transfer `fighter.gold` with the player (already handled by Fighter transfer).

## Design

### Data model
- `Fighter.gold: number` — new field, default `0`. Lives on the creature, persists with Fighter.
- `GoldDrop` component — `{ amount: number }`. Floor-only entity with Position + Renderable + GoldDrop.
- `GoldPickedUp` event — `{ entityId, goldId, amount, totalGold, type }`.

### Pickup logic (action-executor.ts)
- In `pickup()`, check `GoldDrop` BEFORE regular items.
- If gold found: add to fighter.gold, destroy entity, emit event, return 'ok'.
- If no gold: fall through to existing item pickup.

### Enemy gold drops (combat.ts kill function)
- After marking dead, check `fighter.gold > 0`.
- If so, spawn a GoldDrop entity at the enemy's position.

### HUD (HudStrip.tsx)
- Add gold display next to depth: `$ {n}` with gold color (#fd0).

### Save/load
- `fighter.gold` serialized as part of Fighter (add to serialize/deserialize).
- `GoldDrop` registered as component store → auto-serialized by World.toJSON.
- `SavedWorldData` interface: add `goldDrops` field.
- Backward-compatible: World.fromJSON skips missing component/tag stores (null guard).

## Tasks

- [x] Create plan doc
- [x] Add `gold` field to `Fighter` interface + serialization
- [x] Create `GoldDrop` component (`src/components/gold-drop.ts`)
- [x] Export from `src/components/index.ts`
- [x] Register `GoldDrop` store in `World` constructor
- [x] Add `GoldPickedUp` event type
- [x] Update `pickup()` in action-executor to handle gold
- [x] Add `getGoldAt()` in World
- [x] Gold drop on enemy death in `kill()` (combat.ts)
- [x] `spawnGoldDrop()` helper in entity.ts
- [x] Transfer gold on level change (`transferPlayer`) — handled by Fighter transfer
- [x] Update `SavedWorldData` interface
- [x] Add gold to `PlayerStatus` + `syncPlayerStatus()`
- [x] Display gold in HUD strip
- [x] Add `GoldPickedUp` listener in combat-log-listener
- [x] Write tests (7 new tests)
- [x] Build + lint check
- [x] Peer review — fixed save/load backward-compatibility bug
- [x] Update docs
- [x] Guard `spawnGoldDrop` against `amount <= 0`
- [x] Save/load roundtrip test for gold drops
- [x] Gold pickup in right-click context menu
- [x] Fix NaN bug — player builder was missing `gold: 0`
- [x] Move gold from Combat Dummy to all dynamic enemies (10 gold each)
