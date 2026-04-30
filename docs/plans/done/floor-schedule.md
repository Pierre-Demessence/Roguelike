# Floor schedule + depth wiring

Pre-1.0. Pierre approved writing this plan; no code yet.

## Why

Today [src/map/game-map.ts](../../src/map/game-map.ts#L217)
`generateDungeon` hardcodes `themeId: 'volcanic'` and
`depth: 0`. Two separate gaps:

1. **No floor → theme mapping.** Stairs always regenerate the same
   biome.
2. **Depth is dropped.** [run-theme.ts](../../src/map/generation/run-theme.ts)
   accepts `depth` and forwards it to `evaluateParams`
   (ScalableNumber lerp), but `generateDungeon` passes `0`, so the
   ScalableNumber machinery already shipped in Layer 4 is dead code
   for production gameplay.

The research idea `defineFloorSchedule(...)` lives only in
[map-generation-architecture.md](../gamedesign/research/map-generation-architecture.md#L645)
and was explicitly out-of-scope in the [Layer 4 plan](done/layer4-theme-system.md).

## Scope

Two slices, shippable independently:

### Slice A — wire `dungeonLevel` → `runTheme.depth` (small)

- `generateDungeon(width, height, dungeonLevel)` accepts depth.
- Caller [src/game/game.ts](../../src/game/game.ts#L412) passes
  `this.dungeonLevel`.
- `runTheme` already takes `depth`; no engine changes.
- Effect: existing `ScalableNumber` params in volcanic/stone-dungeon
  themes start scaling per floor.
- Risk: any existing theme params that look "balanced at depth 0"
  may shift visibly on floor 1 (which now passes `depth: 1`).
  Audit `volcanic` and `stone-dungeon` ScalableNumber values before
  shipping.

### Slice B — floor schedule (medium)

New module `src/map/generation/floor-schedule.ts`:

```ts
export interface FloorScheduleEntry {
  range: [number, number]; // inclusive, 1-indexed absolute floor
  themeId: string;
}

export interface FloorThemeSelection {
  themeId: string;
  localDepth: number; // 0..1 within the entry's range
}

export function defineFloorSchedule(entries: FloorScheduleEntry[]): FloorSchedule;
export function selectThemeForFloor(schedule: FloorSchedule, floor: number): FloorThemeSelection;
```

- Validation: ranges must be contiguous and non-overlapping starting
  at 1; `floor > lastRange.end` clamps to the final entry with
  `localDepth = 1` (no infinite tower yet).
- `localDepth = (floor - rangeStart) / max(1, rangeEnd - rangeStart)`,
  single-floor ranges yield `localDepth = 0`.

Default schedule (placeholder; only 3 themes registered today):

```ts
defineFloorSchedule([
  { range: [1, 4],  themeId: 'stone-dungeon' },
  { range: [5, 99], themeId: 'volcanic' },
]);
```

Wire in `generateDungeon`:

```ts
const { themeId, localDepth } = selectThemeForFloor(DEFAULT_SCHEDULE, dungeonLevel);
const result = runTheme({ themeId, depth: localDepth /* or absolute? see below */, ... });
```

### Decision needed: what does `runTheme.depth` mean?

Two options, must pick before coding Slice B:

- **Option 1 — absolute floor.** `depth = dungeonLevel`. ScalableNumber
  `perDepth` scales over the whole game (floors 1..N). Simplest;
  what Slice A already does.
- **Option 2 — local depth.** `depth = localDepth` (0..1 within the
  current biome). Matches the research doc's intent: "more lava the
  deeper you go *within caves*". ScalableNumber `perDepth` semantics
  change (now treats `depth` as 0..1 not 1..N), so existing theme
  params need rescaling.

**Recommendation: Option 1 for Slice A, then revisit.** Keep depth
absolute; let themes that care about local progression read
`localDepth` separately. That means extending `RunThemeConfig`:

```ts
interface RunThemeConfig {
  depth: number;        // absolute floor
  localDepth?: number;  // 0..1 within current biome (default 0)
  // ...
}
```

Themes opting in can read `localDepth` from the evaluation context.
Defer the context plumbing to a follow-up if no theme needs it yet.

## Tasks

### Slice A

- [x] Add `dungeonLevel: number` parameter to `generateDungeon` (drop
      unused `_maxRooms`/`_roomMinSize`/`_roomMaxSize` while we're
      changing the signature — they're already prefixed `_`).
- [x] Update caller in `src/game/game.ts`.
- [x] Pass through to `runTheme.depth`.
- [x] Audit `src/map/generation/themes/{stone-dungeon,volcanic}.ts`
      ScalableNumber values; confirm floor-1 output is acceptable.
      (No ScalableNumber usage in either theme today — change is a
      no-op for current gameplay; purely unblocks future use.)
- [x] Update `src/map/generation/run-theme.test.ts` only if behavior
      changes; existing tests use explicit depth so should be stable.
      (No changes needed; tests pass.)

### Slice B

- [x] Create `src/map/generation/floor-schedule.ts` with types,
      `defineFloorSchedule`, `selectThemeForFloor`.
- [x] Tests: contiguous-range validation, clamp past end, localDepth
      math, single-floor ranges.
- [x] Define `DEFAULT_SCHEDULE` (initially `[1,4]→stone-dungeon`,
      `[5,99]→volcanic`).
- [x] Wire `selectThemeForFloor(DEFAULT_SCHEDULE, dungeonLevel)` in
      `generateDungeon`. Remove the hardcoded `themeId: 'volcanic'`.
- [x] Decide & document Option 1 vs Option 2 for `runTheme.depth`.
      Decision: **Option 1** (absolute floor) for V1. Themes that need
      `localDepth` can pick it up from `selectThemeForFloor` directly
      once a use case appears; deferred until then.
- [x] Update [docs/gamedesign/research/map-generation-architecture.md](../gamedesign/research/map-generation-architecture.md)
      to point at the implemented module instead of describing it as
      future work, OR move that section to "implemented" with a link.
- [x] Remove the "Theme variants per depth" deferred row in
      [docs/plans/map-generation-overview.md](map-generation-overview.md#L258)
      once shipped.

### Out of scope (later)

- Branch schedules (side dungeons keyed by `branchId`).
- Per-theme `localDepth` plumbing into `evaluateParams`.
- Schedule overrides via save data / character options.
- More than 2 production themes in the default schedule.
- Tuple lerping in ScalableNumber (already deferred in L4).

## Order of operations

1. Slice A first (low risk, unblocks ScalableNumber).
2. Decide depth semantics.
3. Slice B.
4. Add a 3rd theme to the schedule when one exists.

## Files touched (estimate)

Slice A:

- `src/map/game-map.ts` (signature + call)
- `src/game/game.ts` (one line)
- `src/map/generation/themes/{stone-dungeon,volcanic}.ts` (audit only)

Slice B:

- `src/map/generation/floor-schedule.ts` (new — engine: types,
  `defineFloorSchedule`, `selectThemeForFloor`)
- `src/map/generation/floor-schedule.test.ts` (new)
- `src/content/floor-schedule.ts` (new — `DEFAULT_FLOOR_SCHEDULE`
  data; lives with other game-content registries)
- `src/map/game-map.ts` (use schedule)
- `docs/gamedesign/research/map-generation-architecture.md`
- `docs/plans/map-generation-overview.md`
