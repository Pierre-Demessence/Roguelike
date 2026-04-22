# Pathfinding module extraction (`@pierre/ecs/modules/pathfinding`)

Extract the roguelike's A* into `@pierre/ecs` and wire `basicAI` as
consumer #2 so Path-B promotion is satisfied.

Backlog entry:
[docs/roadmap/ecs-module-backlog.md → `modules/pathfinding` V1](../roadmap/ecs-module-backlog.md#modulespathfinding-v1--shipped-2026-04-22).

## Shape (V1)

```ts
export interface PathNode { x: number; y: number }

export interface FindPathOptions {
  from: PathNode;
  to: PathNode;
  traversable: (x: number, y: number) => boolean;
  neighbors?: (x: number, y: number) => Iterable<PathNode>;
  cost?: (fromX: number, fromY: number, toX: number, toY: number) => number;
  heuristic?: (ax: number, ay: number, bx: number, by: number) => number;
  maxCost?: number;
}

export function findPath(options: FindPathOptions): PathNode[] | null;
```

- Default `neighbors`: 8-directional.
- Default `cost`: `2` cardinal, `3` diagonal (matches current
  roguelike behavior — favors straight corridors).
- Default `heuristic`: Chebyshev (`max(|dx|,|dy|) * 2 + min(|dx|,|dy|)`).
- Key encoding: `"x,y"` string keys (unbounded, matches
  `modules/spatial` convention; current roguelike's `y*10000+x` trick
  is grid-size-dependent and doesn't belong in the engine).
- Returns ordered waypoints **excluding** start, **including** goal
  (matches current contract).
- No ECS touch points — pure algorithm module, `EcsWorld`-independent.

## Consumers after landing

1. `Game.requestAutoPath` → uses adapter gated by `explored`.
2. `basicAI` → uses adapter **without** explored gating (monsters
   aren't fog-limited).

Both go through a small roguelike-side adapter
`src/mechanics/map-pathfinding.ts`:

```ts
export function findMapPath(
  map: GameMap,
  from: PathNode,
  to: PathNode,
  opts?: { requireExplored?: boolean },
): PathNode[] | null
```

## Tasks

- [x] **1. Module scaffold** — create
  `packages/ecs/src/modules/pathfinding/` with `pathfinding.ts`,
  `index.ts`, `README.md`.
- [x] **2. Implementation** — port the current A* with string keys,
  parametric `neighbors` / `cost` / `heuristic` / `traversable`.
- [x] **3. Engine unit tests**
  (`packages/ecs/src/modules/pathfinding/pathfinding.test.ts`) —
  engine-agnostic: grid-blocked-by-predicate, unreachable, maxCost,
  straight-preferring behavior, 4-dir via `neighbors` override,
  custom cost (terrain-weighted) smoke test.
- [x] **4. Package export** — re-export from
  `packages/ecs/src/index.ts` (via existing `./modules/*` wildcard).
- [x] **5. Roguelike adapter** — create
  `src/mechanics/map-pathfinding.ts` with `findMapPath` that builds
  the `traversable` / `cost` callbacks from a `GameMap`.
- [x] **6. Wire `Game.requestAutoPath`** — swap `findPath(map, ...)`
  for `findMapPath(map, from, to, { requireExplored: true })`.
- [x] **7. Wire `basicAI`** — replace `chaseTarget` greedy logic with
  `findMapPath` + step-one-tile; keep bump-attack behavior when
  adjacent to player. Preserve `canMove` / `canAttack` flags.
- [x] **8. Delete `src/mechanics/pathfinding.ts`** and its test — no
  relay shim (per `AGENTS.md` override + user memory rule).
- [x] **9. Validate** — `npm test` (914 passed), `npm run build` (ok).
- [x] **10. Docs**
  - Update [docs/technical/pathfinding.md](../technical/pathfinding.md)
    to point at the module + the adapter.
  - Update [docs/roadmap/ecs-module-backlog.md](../roadmap/ecs-module-backlog.md):
    mark `modules/pathfinding` as ✅ shipped with the same V1/V2
    convention used for `modules/camera`. V2 captures deferred
    features (JPS, flow fields, bidirectional, path smoothing).
    (Also dedup'd pre-existing triplication of the backlog file
    — 3 full copies of the content collapsed to a single canonical
    copy; file dropped from 1777 to 691 lines.)
  - `docs/INDEX.md` needs no change — already points at the technical
    doc.
- [x] **11. Move plan** — stage `docs/plans/pathfinding-module.md` →
  `docs/plans/done/pathfinding-module.md` as part of the final
  commit.

## Deferred to V2

- Jump Point Search (JPS).
- Flow fields (multi-agent goal fields).
- Path smoothing / line-of-sight post-processing.
- Bidirectional search.
- Incremental re-plan (D* Lite).

Each promotes on its own ≥2-consumer rule.

## Non-goals

- No `Path` component. Consumers store paths how they want (the
  roguelike keeps `Game.autoPath` array; AI re-plans per tick).
- No `makePathfindingSystem`. A* is a pure function; wrapping it in a
  system would be ceremony without value — the call site knows when
  to re-plan.
