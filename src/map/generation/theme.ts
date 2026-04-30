import type { Role, RoleCell, RoleGrid } from './roles';
import type { TileId } from '@/types/tile';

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

// ---- L5 placeholders ----

export interface SpawnTable {
  entries: ReadonlyArray<unknown>;
}

export interface PrefabPool {
  entries: ReadonlyArray<unknown>;
}

// ---- Theme (full V1 shape) ----

export interface Theme {
  readonly id: string;
  readonly ambient?: AmbientStyle;
  readonly displayName: string;
  readonly loot: SpawnTable;
  readonly monsters: SpawnTable;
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
