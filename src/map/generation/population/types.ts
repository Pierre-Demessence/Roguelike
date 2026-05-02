import type { EntityTemplate } from '@pierre/ecs/template';

import type { World } from '@/game/world';
import type { Role, RoleCell } from '@/map/generation/roles';
import type { ScalableNumber, Theme } from '@/map/generation/theme';

// ---- Spawn-table types (replace L4 SpawnTable placeholder) ----

/**
 * Race-centric monster entry. The populator expands one entry into one
 * `SpawnTemplate` per compatible class (via `getValidClassIds`) plus an
 * optional classless template (when the race allows being classless).
 *
 * Range gating (`minD` / `maxD` / `spawnWeight` / `themes`) is read from
 * the race registry by default; the optional fields below let a theme
 * override the registry value or apply a multiplicative bias.
 */
export interface MonsterEntry {
  /** Override `race.maxD`. Use sparingly — prefer registry-level gating. */
  readonly maxD?: number;
  /** Override `race.minD`. Use sparingly — prefer registry-level gating. */
  readonly minD?: number;
  /** Where the monster may spawn. Default: `{ role: 'Floor' }`. */
  readonly placement?: { readonly role: Role; readonly variant?: string };
  /** Race id (required). */
  readonly raceId: string;
  /**
   * Multiplier applied to the race's effective `spawnWeight`. Defaults
   * to 1. Use for theme-specific bias (e.g. doubled goblin weight in a
   * goblin-flavored theme) without touching the global race registry.
   */
  readonly spawnWeightMul?: number;
  /** Override `race.themes`. Empty array == theme-agnostic for this entry. */
  readonly themes?: readonly string[];
}

export interface MonsterTable {
  /** Optional override; defaults to `subBudgets(Dthis).enemy`. */
  readonly budgetOverride?: ScalableNumber;
  readonly entries: readonly MonsterEntry[];
}

export interface LootEntry {
  /** Where this entry may drop. Default: `{ role: 'Floor' }`. */
  readonly placement?: { readonly role: Role; readonly variant?: string };
  /** Either a fixed item template id or a material generator key. */
  readonly source: { readonly kind: 'template'; readonly id: string } | { readonly kind: 'material' };
  /** Relative weight inside the theme's pool. */
  readonly weight: number;
}

export interface LootTable {
  /** Items per eligible cell, depth-scaled. */
  readonly density: ScalableNumber;
  readonly entries: readonly LootEntry[];
}

// ---- Prefab pool (replaces L4 placeholder) ----

export interface PrefabPool {
  readonly entries: readonly { readonly prefabId: string; readonly weight: number }[];
  /** Hard cap per floor, depth-scaled. */
  readonly maxCount: ScalableNumber;
}

// ---- Placement context ----

export interface PlacementContext {
  readonly depth: number;
  readonly height: number;
  readonly roleMap: ReadonlyArray<ReadonlyArray<RoleCell>>;
  readonly seed: number;
  readonly spawn: { readonly x: number; readonly y: number };
  readonly stairs: { readonly x: number; readonly y: number };

  readonly width: number;
  readonly world: World;
  isOccupied: (x: number, y: number) => boolean;
  markOccupied: (x: number, y: number) => void;

  randomFloorTile: () => { readonly x: number; readonly y: number } | null;
  randomTileMatching: (pred: (cell: RoleCell, x: number, y: number) => boolean) => { readonly x: number; readonly y: number } | null;
  /**
   * Deterministic RNG forked from the floor seed. Returns a float in
   * [0, 1). Shared across populators in fixed order; identical seed
   * with identical populators produces deterministic entity placements.
   */
  readonly rng: () => number;
  roleCellsOf: (role: Role) => readonly { readonly x: number; readonly y: number }[];
  spawnAt: (template: EntityTemplate, x: number, y: number) => number;
  variantCellsOf: (role: Role, variant: string) => readonly { readonly x: number; readonly y: number }[];
}

// ---- Populator ----

export interface Populator {
  readonly id: string;
  run: (theme: Theme, ctx: PlacementContext) => PopulatorReport;
}

export interface PopulatorReport {
  diagnostics?: Record<string, unknown>;
  dropped: number;
  placed: number;
}
