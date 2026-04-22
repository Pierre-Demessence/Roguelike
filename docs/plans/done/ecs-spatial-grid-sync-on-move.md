# `makeGridSyncOnMove` helper for `@pierre/ecs/modules/spatial`

Second rung-4 finding: Asteroids and Shooter ship byte-for-byte
identical `onMove` bodies that project prev/next positions through
`cellOfPoint` and call `grid.move(id, from, to)`. Canning this
5-line body removes one reason to copy-paste between prototypes and
marks the motion ↔ spatial seam with a named primitive.

## Goals

- Ship a free factory `makeGridSyncOnMove({ grid, cellSize })` that
  returns an `onMove` callback compatible with
  `makeVelocityIntegrationSystem`.
- Skip the `grid.move` call when prev/next project to the same cell
  (existing consumers already short-circuit; preserve behavior).
- Accept any subtype of `HashGrid2D` via structural typing — callers
  shouldn't need a cast.

## Non-goals

- No factory for `cellOf(x, y)` partialising `cellOfPoint` (POSTMORTEM
  scope, but Pierre locked scope at "just the onMove helper").
- No despawn/lifecycle helper — stays in the prototype's app code.
- No change to HashGrid2D API surface.

## API

```ts
import type { Position } from '../transform/position';
import { HashGrid2D } from './hash-grid-2d';
import { cellOfPoint } from './projections';

export interface GridSyncOnMoveOptions {
  grid: HashGrid2D;
  cellSize: number;
}

export type GridSyncOnMove = <TCtx>(
  ctx: TCtx,
  id: EntityId,
  prev: Readonly<Position>,
  next: Readonly<Position>,
) => void;

export function makeGridSyncOnMove(
  options: GridSyncOnMoveOptions,
): GridSyncOnMove;
```

Shape matches `VelocityIntegrationOptions<TCtx>['onMove']` exactly
(same positional args, generic in ctx).

## Consumer-after diff (Asteroids / Shooter)

Before:

```ts
export function cellOf(x: number, y: number) {
  return cellOfPoint(x, y, CELL_SIZE);
}
// ...
onMove(ctx, id, prev, next) {
  const p = cellOf(prev.x, prev.y);
  const n = cellOf(next.x, next.y);
  if (p.x !== n.x || p.y !== n.y)
    ctx.grid.move(id, p, n);
}
```

After:

```ts
onMove: makeGridSyncOnMove({ grid: state.grid, cellSize: CELL_SIZE })
```

`cellOf` wrapper stays (still used by spawn/despawn). Net: ~5 LOC
removed per prototype.

## Implementation subtasks

- [x] New file `packages/ecs/src/modules/spatial/grid-sync.ts`
  exporting `makeGridSyncOnMove`, `GridSyncOnMoveOptions`,
  `GridSyncOnMove`.
- [x] Export from `packages/ecs/src/modules/spatial/index.ts`.
- [x] Unit tests `grid-sync.test.ts` covering: moves id when cells
  differ, no-op when cells match, works with HashGrid2D that already
  has the entity at `prev`, integrates with
  `makeVelocityIntegrationSystem`.
- [x] Update `packages/ecs/src/modules/spatial/README.md`.
- [x] Migrate Asteroids: replace the inline onMove body in `main.ts`
  with `makeGridSyncOnMove` call. No other changes.
- [x] Migrate Shooter: same.
- [x] Update rung-4 POSTMORTEM finding #2 with a "resolved" marker
  referencing the helper.
- [x] Re-run `npm test` and `npm run build`.
- [x] Peer-review loop via subagent.
- [x] Move plan to `docs/plans/done/` in the same commit.

## Validation

- Both prototypes play identically.
- Test suite passes.
- Build passes.
- Engine surface grows by one helper + two types.
