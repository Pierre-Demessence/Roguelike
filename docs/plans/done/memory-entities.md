# Persist stationary entities through fog

Items and corpses should stay visible on tiles the player has explored
but no longer sees. Moving entities (creatures) still require live FOV.

## Scope

**In-scope**

- A stationary entity = has `ItemInfoDef` **OR** has `DeadTag`.
- On tiles with `explored && !visible`, render stationary entities with
  the same 60% black darkening the renderer already applies to
  explored-but-not-visible map tiles.
- Stack badges (`+N`) extend to explored tiles: count only stationary
  entities, since mobile entities aren't trustworthy in memory.
- Live visible tiles: no behavior change.
- Unexplored tiles: no change (nothing renders).

**Out-of-scope**

- Corpse "decay" over time.
- Tracking monsters seen "last known at (x, y)".
- Persisting items/corpses across save/load — already handled by the
  existing persistence layer; this change is render-only.

## Implementation

- `BaseRenderer.isStationary(world, id): boolean` protected helper
  (both subclass renderers need identical logic).
- `AsciiRenderer.renderEntities`: split the collected list into
  `live` and `memory` groups; memory entries use the existing
  dark-palette color variant (`tileColor(..., false)` already exists
  for map tiles; entity `fgColor` gets multiplied down via
  `ctx.globalAlpha = 0.4`).
- `TileRenderer.renderEntities`: draw memory sprites, then overlay
  the same `rgba(0,0,0,0.6)` the map tiles use under `!visible`.
- `BaseRenderer.renderStackBadges`: extend the visible-only check to
  also accept explored tiles, but count only stationary entities.

## Tasks

- [x] Add `BaseRenderer.isStationary(world, id)` helper (items,
      corpses, gold drops).
- [x] Update `AsciiRenderer.renderEntities` to fade memory entries
      uniformly (per-glyph `globalAlpha = 0.5`).
- [x] Update `TileRenderer.renderEntities` to composite stacked
      memory sprites via an offscreen canvas for uniform fade
      without double-darkening the floor.
- [x] Update `BaseRenderer.renderStackBadges` to count stationary
      entities on explored tiles in addition to the live case.
- [x] Update `buildTileTooltipData` to include stationary entities
      on fog tiles (items, corpses, gold).
- [x] Lift `!data.visible` gate in context-menu handler so
      right-click examine works on fog tiles.
- [x] Remove `data.visible` gate in `MapTooltip` so the hover
      tooltip lists remembered entities on fog tiles.
- [x] Run `npm test` — 915/915 passing.
- [x] Run `npm run build` — passing.
- [x] Manual verification: dropped items + corpses + gold remain
      visible (faded) on explored tiles; stack ordering identical
      to visible; tooltips and right-click examine work.
- [ ] Commit (plan file to `done/` in same commit).

## Risks

- `world.itemInfos.has(id)` — verify `ComponentStore.has` exists.
- `world.dead.has(id)` — TagStore API already has `.has` (confirmed).
- Performance: explored tile set can be large; iterate only the
  viewport (same `vx/vy` loop as stack badges) not `world.query`.

## Success criteria

- Dropped items and enemy corpses stay on screen (darkened) after the
  player walks out of visual range of them.
- Moving monsters do NOT persist in memory.
- All tests pass; build passes.
