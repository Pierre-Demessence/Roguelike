# Visibility as a Component (B9)

Originally deferred from [ecs-engine-audit.md §B9](done/ecs-engine-audit.md#b9-visibility-as-a-component-design-decision).
Reactivated 2026-04-30 to unblock pet/summon, scry, monster AI 2.0, and
darkness-mechanic features tracked in
[docs/roadmap/IDEA-BOX.md](../roadmap/IDEA-BOX.md).

## Goal

Move per-tile visibility/exploration off `Tile` and onto a `Vision`
component. V1 keeps behavior identical (only the player has Vision; AI
and rendering still read shared player visibility) but the structural
change is multi-perceiver-ready: any future entity can gain Vision
without touching the system or consumers' shape.

## Design

### Component

```ts
// src/components/vision.ts
export interface Vision {
  width: number;          // matches map dims at last compute
  height: number;
  visible: Uint8Array;    // length = width * height, 1 = currently in FOV
  explored: Uint8Array;   // length = width * height, 1 = ever seen, persisted
  range: number;          // last-known FOV radius (cached for change detection)
  dirty: boolean;         // forces a recompute on next FOV system run
}

export const VisionDef: ComponentDef<Vision>;
```

- Byte-per-cell `Uint8Array`. ~3 KB per perceiver on an 80×40 map.
- `serialize` emits `{ width, height, range, explored: number[] }`. `visible` is transient (reset to 0 and `dirty=true` on load).
- `deserialize` reconstructs `Uint8Array`s and validates lengths.
- Index helper: `idx(x, y, width) = y * width + x`.

### System

`fovSystem` becomes:

1. Iterate every entity with `(Vision, Position)`.
2. For each: if vision dims don't match map → reallocate (`explored`
   is preserved only if dims match; otherwise reset because cell
   indices changed meaning).
3. Compute FOV radius from `computeCombatStats(world, id).fovRadius`
   when the entity has `Fighter`; else fall back to `vision.range`.
4. If `position` is dirty OR `vision.range !== prevRange` OR
   `vision.dirty` → reset `visible`, run `computeFieldOfView`, set
   bits on `visible` and `explored`.

V1: only the player has Vision, so the loop runs once per turn.

### Consumer API

`src/dev/dev-mode.ts` becomes the single seam for "the player's
visibility". Helpers take coords + the player's Vision view:

```ts
isTileVisibleForRender(vision, x, y)
isTileExploredForRender(vision, x, y)
isEntityTileVisibleForRender(vision, x, y)
```

Renderers, tooltip, and game.ts pull `world.visions.get(playerId)` once
per render frame and pass it into the helpers.

AI's mutual-sight check reads the same player Vision directly.

`map-pathfinding.ts` `requireExplored` reads vision.explored.

`devtools.ts`'s "explore all" sets bytes on the player's
`vision.explored` instead of `tile.explored`.

### Map / save changes

- Drop `visible` and `explored` from `Tile`.
- Drop `GameMap.resetVisibility()`.
- Drop `tile.explored` from `SavedMapTile` (saves break — fine, `SAVE_VERSION=0`).
- Add `Vision` to `SavedWorldData` (auto-handled by the engine's component-registry serialization; just type-level).

## Subtasks

- [x] Create `src/components/vision.ts` with `Vision` + `VisionDef`. Export from `components/index.ts`.
- [x] Register `visions` store on `World` in `src/game/world.ts`.
- [x] Spawn the player with a Vision component (at `createPlayer`, post-`transferPlayer` on level transitions, and ensure-on-first-FOV-run as a defensive net for tests).
- [x] Rewrite `src/systems/fov.ts` to iterate `world.visions` + `Position`, ensure dim match, reset `visible`, compute, write to component.
- [x] Update `src/dev/dev-mode.ts` helpers: take `(vision, x, y)`. Update all renderers and the tooltip to call them with `world.visions.get(playerId)`.
- [x] Replace stray `map.tiles[wy][wx].visible` in `base-renderer.ts` (range overlay) with the Vision-based check.
- [x] Update `src/systems/ai.ts` mutual-sight check to read player's Vision component.
- [x] Update `src/game/game.ts` (single `tile.visible` site).
- [x] Update `src/game/devtools.ts` ("explore all" + vision-checked debug) to write/read player Vision.
- [x] Update `src/game/tile-tooltip.ts` to read player Vision.
- [x] Update `src/mechanics/map-pathfinding.ts` `requireExplored` to read player Vision.
- [x] Drop `visible` and `explored` from `Tile` interface and `createTile`/`fromJSON`/`toJSON` in `GameMap`. Remove `resetVisibility()`.
- [x] Update `SavedMapTile` (drop `explored`).
- [x] Update tests: `ai.test.ts`, `tile-tooltip.test.ts`, `minimap-renderer.test.ts`, `game-map.test.ts`, `auto-path.test.ts`. Build helper `setExplored(world, playerId, ...)` for test setup.
- [x] Run `npm run typecheck`, `npm test`, `npm run lint`.
- [x] Update `docs/agent/README.md` invariants and `docs/technical/systems.md` FOV section.
- [x] Mandatory peer-review loop (subagent) — fix all reported items.
- [x] Move plan to `docs/plans/done/` in the final commit.

## Out of scope (future work)

- Multi-perceiver consumers (AI reads its own Vision, render OR-merges
  player + ally visions). Add when the first ally/scry feature ships.
- `Knowledge` component for remembered entities/items (separate
  feature, not required by this refactor).
- Per-enemy FOV computation (gameplay change — pairs with stealth /
  perception design pass).
- Darkness / lighting (orthogonal feature; FOV computation gains a
  light-aware mode).
