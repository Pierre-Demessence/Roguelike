# Per-theme map size and loot density

Status: done
Owner: Pierre
Last-updated: 2026-04-30

## Motivation

Two constants in `src/config/constants.ts` force every floor to use the
same shape and population, regardless of biome or depth:

- `MAP_WIDTH = 80`, `MAP_HEIGHT = 60` — passed to `generateDungeon`,
  which forwards them to `runTheme` as the noise-grid request size.
- `MAX_ITEMS_PER_ROOM = 2` — used by `Game.populateRoom` to pick
  `randomInt(0, MAX_ITEMS_PER_ROOM)` items, and by
  `Game.randomMaterialItem` as the loot-budget normalizer.

Both should be **theme-owned, depth-scalable** values so different
biomes can have different sizes and loot density, and so values can
scale with run depth via the existing `Scalable<number>` system
(`{ base, perDepth, min, max }`).

## Requirements (EARS)

- THE SYSTEM SHALL allow each `Theme` to declare its own map size
  (`width`, `height`) as `Scalable<number>` values.
- THE SYSTEM SHALL allow each `Theme` to declare its loot density
  (items per room) as a `Scalable<number>` value.
- WHEN no `mapSize` is declared on a theme, THE SYSTEM SHALL fall back
  to a documented engine-wide default (`80 × 60`, the current value).
- WHEN no loot density is declared, THE SYSTEM SHALL fall back to
  `2` items-per-room max (the current value).
- WHEN `generateDungeon` is called, IT SHALL resolve the active theme's
  `mapSize` against the absolute floor depth and use the resolved
  values for the noise-grid request.
- WHEN `Game.populateRoom` runs, IT SHALL resolve the active theme's
  loot density against the floor depth and use the resolved value as
  the upper bound for the per-room item count.
- THE SYSTEM SHALL not bump `SAVE_VERSION`; runs in progress can break
  freely (pre-1.0 invariant).

## Design

### A. `Theme.mapSize` (per-theme map dimensions)

Extend the `Theme` interface in `src/map/generation/theme.ts`:

```ts
export interface Theme {
  // ...existing...
  readonly mapSize?: {
    readonly width: Scalable<number>;
    readonly height: Scalable<number>;
  };
}
```

Engine-wide defaults live in a new module `src/map/generation/defaults.ts`
(or in `theme.ts`):

```ts
export const DEFAULT_THEME_WIDTH = 80;
export const DEFAULT_THEME_HEIGHT = 60;
```

`generateDungeon` no longer takes width/height — it resolves them from
the theme:

```ts
// Before
export function generateDungeon(width, height, dungeonLevel) { ... }

// After
export function generateDungeon(dungeonLevel: number) {
  const { themeId } = selectThemeForFloor(DEFAULT_FLOOR_SCHEDULE, dungeonLevel);
  const theme = getTheme(themeId);
  const width = evaluateScalable(theme.mapSize?.width ?? DEFAULT_THEME_WIDTH, dungeonLevel);
  const height = evaluateScalable(theme.mapSize?.height ?? DEFAULT_THEME_HEIGHT, dungeonLevel);
  // ...
}
```

Both shipped themes (`stone-dungeon`, `volcanic`) get an explicit
`mapSize: { width: 80, height: 60 }` to preserve current behavior.

`MAP_WIDTH` / `MAP_HEIGHT` deleted from `constants.ts`.

### B. `Theme.loot.density` (per-theme loot density)

Extend `SpawnTable` (or just the `loot` field) to carry density:

```ts
export interface SpawnTable {
  entries: ReadonlyArray<unknown>;
  // V1: simple max-items-per-room knob. Future: full density curve.
  density?: { itemsPerRoom?: Scalable<number> };
}
```

Default = `2` (matches current `MAX_ITEMS_PER_ROOM`).

`Game.populateRoom`:

```ts
// Before
const itemCount = randomInt(0, MAX_ITEMS_PER_ROOM);

// After
const max = evaluateScalable(theme.loot.density?.itemsPerRoom ?? 2, this.dungeonLevel);
const itemCount = randomInt(0, Math.max(0, Math.floor(max)));
```

`Game.randomMaterialItem` similarly resolves the same value for the
budget normalizer:

```ts
// Before
const targetP = subBudgets(Dthis).loot / Math.max(1, MAX_ITEMS_PER_ROOM);

// After
const max = evaluateScalable(theme.loot.density?.itemsPerRoom ?? 2, this.dungeonLevel);
const targetP = subBudgets(Dthis).loot / Math.max(1, max);
```

Theme accessor: `Game` needs to resolve the active theme. Cleanest way:
expose `currentTheme` on `Game` (resolved at the same time as
`generateLevel`) and read it in the populate methods. Avoids re-doing
the schedule lookup per room.

`MAX_ITEMS_PER_ROOM` deleted from `constants.ts`.

## Edge cases

- Themes that don't declare `mapSize` → fall back to defaults.
- Themes that declare `density.itemsPerRoom` as `0` → no items spawn
  in any room (valid, e.g. an "empty halls" theme).
- `evaluateScalable` returning a non-integer → floor it before
  `randomInt` (which expects integers).
- Existing saves: map-size at gen time was 80×60 hard-coded;
  saved maps already store actual width/height per `GameMap`, so
  loading is unaffected. Loot density only affects new generation.

## Tasks

- [x] Add `mapSize` field to `Theme` interface
- [x] Add `density` field to `SpawnTable` interface
- [x] Add `DEFAULT_THEME_WIDTH` / `DEFAULT_THEME_HEIGHT` constants
- [x] Update `generateDungeon` signature: `(dungeonLevel) => GeneratedDungeon`
- [x] Update both shipped themes (stone-dungeon, volcanic) with explicit `mapSize`
- [x] Resolve theme loot density in `Game.populateRoom` and `randomMaterialItem`
- [x] Store the active theme on `Game` per generated level
- [x] Delete `MAP_WIDTH`, `MAP_HEIGHT`, `MAX_ITEMS_PER_ROOM` from `constants.ts`
- [x] Update all `MAP_WIDTH/MAP_HEIGHT/MAX_ITEMS_PER_ROOM` importers
- [x] Run lint + typecheck + tests
- [x] Move plan to `docs/plans/done/`
