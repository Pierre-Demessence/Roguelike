import type { LootTable, MonsterTable, PrefabPool } from './population/types';
import type { Role, RoleCell, RoleGrid } from './roles';
import type { TileId } from '@/types/tile';

// ---- Engine defaults ----

/** Fallback noise-grid width when a theme does not declare `mapSize.width`. */
export const DEFAULT_THEME_WIDTH = 80;
/** Fallback noise-grid height when a theme does not declare `mapSize.height`. */
export const DEFAULT_THEME_HEIGHT = 60;

// ---- Scalable params ----

export interface ScalableNumber {
  base: number;
  max?: number;
  min?: number;
  perDepth?: number;
}

export type Scalable<T> = T extends number ? number | ScalableNumber : T;

export type ScalableParams<P> = {
  [K in keyof P]: Scalable<P[K]>;
};

// ---- Configured step ----

export interface ConfiguredStep<P = unknown> {
  params: ScalableParams<P>;
  step: string;
  weight?: number;
}

// ---- Tile binding ----

export type WeightedTiles = ReadonlyArray<{ tile: TileId; weight: number }>;

export type TileBinding
  = | TileId
    | WeightedTiles
    | {
      default: TileId | WeightedTiles;
      [variant: string]: TileId | WeightedTiles;
    };

// ---- Validation ----

export interface ValidationProfile {
  blockedBy?: TileId[];
  maxDeadEnds?: number;
  maxWalkableRatio?: number;
  /** Minimum height of the trimmed/playable grid in tiles. Used after `trim_to_floor`. */
  minBboxHeight?: number;
  /** Minimum width of the trimmed/playable grid in tiles. Used after `trim_to_floor`. */
  minBboxWidth?: number;
  minLoopCount?: number;
  minWalkableRatio?: number;
  requireConnected?: boolean;
  stairsReachable?: 'always' | 'unlessBlockedBy';
}

// ---- Ambient ----

export interface AmbientStyle {
  fogTint?: string;
  globalTint?: string;
  lightLevel?: number;
}

// ---- L5 population types (re-exported for convenience) ----

export type { LootTable, MonsterTable, PrefabPool } from './population/types';

// ---- Map size ----

export interface ThemeMapSize {
  readonly height: Scalable<number>;
  readonly width: Scalable<number>;
}

// ---- Theme (full V1 shape) ----

export type ThemeMilestone = 'boss' | 'normal' | 'shop';

export interface Theme {
  readonly id: string;
  readonly ambient?: AmbientStyle;
  readonly displayName: string;
  readonly loot?: LootTable;
  /**
   * Loot drops per eligible cell. Constant across depth. Falls back to
   * `LOOT_DENSITY` from `mechanics/power/encounter-tuning` when absent.
   */
  readonly lootDensity?: number;
  /**
   * Requested noise-grid dimensions for this theme. The actual map size
   * after `trim_to_floor` may be smaller. Falls back to engine defaults
   * (`DEFAULT_THEME_WIDTH` / `DEFAULT_THEME_HEIGHT`) when absent.
   */
  readonly mapSize?: ThemeMapSize;
  /**
   * Future-proofing for milestone floors (research §5 Q9). The pipeline
   * does not branch on this yet — it is reserved so adding boss/shop
   * floors later is a pure data change rather than a schema migration.
   * Default `'normal'`.
   */
  readonly milestone?: ThemeMilestone;
  /**
   * Monsters per eligible cell. Constant across depth. Falls back to
   * `MONSTER_DENSITY` from `mechanics/power/encounter-tuning` when absent.
   */
  readonly monsterDensity?: number;
  readonly monsters?: MonsterTable;
  readonly pipeline: ReadonlyArray<ConfiguredStep>;
  readonly prefabs?: PrefabPool;
  readonly tileFor: Readonly<Record<Role, TileBinding>>;
  readonly validation?: ValidationProfile;
}

// ---- Resolution ----

export function applyTheme(
  theme: Theme,
  grid: RoleGrid,
): { tiles: TileId[][] } | { error: string } {
  const tiles: TileId[][] = [];

  for (let y = 0; y < grid.length; y++) {
    tiles[y] = [];
    for (let x = 0; x < grid[y].length; x++) {
      const cell = grid[y][x];
      const binding = theme.tileFor[cell.role];
      if (!binding) {
        return { error: `No tile binding for role "${cell.role}"` };
      }
      const resolved = resolveTile(binding, cell);
      if ('error' in resolved)
        return resolved;
      tiles[y][x] = resolved.tileId;
    }
  }

  return { tiles };
}

export function resolveTile(
  binding: TileBinding,
  cell: RoleCell,
): { tileId: TileId } | { error: string } {
  // Simple TileId
  if (typeof binding === 'string') {
    return { tileId: binding };
  }

  // WeightedTiles
  if (Array.isArray(binding)) {
    return { tileId: pickWeighted(binding, cell) };
  }

  // Variant-keyed map
  const map = binding as Record<string, TileId | WeightedTiles>;
  const variant = cell.variant ?? 'default';
  const entry = map[variant] ?? map.default;
  if (!entry) {
    return { error: `No binding for variant "${variant}" and no default for role "${cell.role}"` };
  }
  if (typeof entry === 'string')
    return { tileId: entry };
  return { tileId: pickWeighted(entry, cell) };
}

function pickWeighted(entries: WeightedTiles, cell: RoleCell): TileId {
  // Deterministic weighted pick from visualSeed. When no visualSeed, use 0.
  const seed = cell as unknown as { visualSeed?: number };
  const unit = ((seed.visualSeed ?? 0) >>> 0) / 0x100000000;
  const totalWeight = entries.reduce((sum, e) => sum + e.weight, 0);
  let target = unit * totalWeight;
  for (const entry of entries) {
    target -= entry.weight;
    if (target <= 0)
      return entry.tile;
  }
  return entries.at(-1)!.tile;
}
