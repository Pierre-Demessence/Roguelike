import type { EntityTemplate } from '@pierre/ecs/template';

import type { PlacementContext } from './types';
import type { EntityId } from '@/components';
import type { World } from '@/game/world';
import type { Role, RoleCell } from '@/map/generation/roles';

/**
 * Deterministic mulberry32 PRNG. Same algorithm as the orchestrator's
 * internal rng so population tests can reproduce pipeline output.
 */
function createRng(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x6D2B79F5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function key(x: number, y: number, width: number): number {
  return y * width + x;
}

export interface CreatePlacementContextArgs {
  readonly depth: number;
  readonly height: number;
  readonly roleMap: ReadonlyArray<ReadonlyArray<RoleCell>>;
  readonly seed: number;
  readonly spawn: { readonly x: number; readonly y: number };
  readonly stairs: { readonly x: number; readonly y: number };
  readonly width: number;
  readonly world: World;
}

export function createPlacementContext(args: CreatePlacementContextArgs): PlacementContext {
  const { depth, height, roleMap, seed, spawn, stairs, width, world } = args;
  const rng = createRng(seed);
  const occupied = new Set<number>();

  // Pre-bucket role cells for O(1) roleCellsOf / variantCellsOf
  const roleBuckets = new Map<Role, { x: number; y: number }[]>();
  const variantBuckets = new Map<string, { x: number; y: number }[]>();
  const allFloorCells: { x: number; y: number }[] = [];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const cell = roleMap[y][x];

      let bucket = roleBuckets.get(cell.role);
      if (!bucket) {
        bucket = [];
        roleBuckets.set(cell.role, bucket);
      }
      bucket.push({ x, y });

      if (cell.variant !== undefined) {
        const vkey = `${cell.role}:${cell.variant}`;
        let vbucket = variantBuckets.get(vkey);
        if (!vbucket) {
          vbucket = [];
          variantBuckets.set(vkey, vbucket);
        }
        vbucket.push({ x, y });
      }

      if (cell.role === 'Floor') {
        allFloorCells.push({ x, y });
      }
    }
  }

  // Pre-mark spawn and stairs as occupied so populators never stack on them
  occupied.add(key(spawn.x, spawn.y, width));
  occupied.add(key(stairs.x, stairs.y, width));

  return {
    depth,
    height,
    rng,
    roleMap,
    seed,
    spawn,
    stairs,
    width,
    world,

    isOccupied(x: number, y: number): boolean {
      return occupied.has(key(x, y, width));
    },

    markOccupied(x: number, y: number): void {
      occupied.add(key(x, y, width));
    },

    randomFloorTile(): { x: number; y: number } | null {
      if (allFloorCells.length === 0)
        return null;
      const idx = Math.floor(rng() * allFloorCells.length);
      return allFloorCells[idx];
    },

    randomTileMatching(
      pred: (cell: RoleCell, x: number, y: number) => boolean,
    ): { x: number; y: number } | null {
      const candidates: { x: number; y: number }[] = [];
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          if (pred(roleMap[y][x], x, y)) {
            candidates.push({ x, y });
          }
        }
      }
      if (candidates.length === 0)
        return null;
      const idx = Math.floor(rng() * candidates.length);
      return candidates[idx];
    },

    roleCellsOf(role: Role): readonly { x: number; y: number }[] {
      return roleBuckets.get(role) ?? [];
    },

    spawnAt(template: EntityTemplate, x: number, y: number): EntityId {
      const id = world.spawn(template, { position: { x, y } });
      occupied.add(key(x, y, width));
      return id;
    },

    variantCellsOf(role: Role, variant: string): readonly { x: number; y: number }[] {
      return variantBuckets.get(`${role}:${variant}`) ?? [];
    },
  };
}
