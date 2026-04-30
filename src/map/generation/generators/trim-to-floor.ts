import type { Generator, GeneratorContext } from '../generator';
import type { Role, RoleGrid } from '../roles';

export interface TrimToFloorParams {
  /** 8-connected dilation thickness around floor cells. Default 1. */
  ringThickness?: number;
}

/**
 * Trim the role grid to a tight bbox around `(interior ∪ K-step dilation)`,
 * where "interior" is every cell whose role is not `Wall` and not `Void`
 * (Floor, Surface, Stairs, Doors, Decorations, Vaults — anything the level
 * authored as intentional terrain).
 *
 * - Cells outside the dilation ring are rewritten to role `Void`
 *   (this overwrites any previous role at those cells, including Wall).
 * - The grid is then cropped in place to the bbox of `(interior ∪ ring)`,
 *   so subsequent steps and the orchestrator must read dimensions from
 *   `grid.length` / `grid[0].length` rather than the original ctx values.
 * - K=1 (default) is required for the level's outer wall to autotile-edge
 *   against `Void` neighbors instead of bleeding into hidden wall mass.
 *
 * Returns an error when no interior cells exist.
 */
export class TrimToFloorGenerator implements Generator {
  readonly id = 'trim_to_floor';
  readonly contract = {
    requires: ['Floor'] as Role[],
    writeMode: 'crop' as const,
    writes: ['Void'] as Role[],
  };

  private readonly ringThickness: number;

  constructor(params: TrimToFloorParams) {
    this.ringThickness = params.ringThickness ?? 1;
  }

  run(ctx: GeneratorContext): void | { error: string } {
    const { grid } = ctx;
    const height = grid.length;
    const width = grid[0]?.length ?? 0;
    if (width === 0 || height === 0)
      return { error: 'Empty grid.' };

    const ring = computeFloorDilation(grid, width, height, this.ringThickness);

    let count = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (!ring[y * width + x]) {
          grid[y][x] = { role: 'Void' };
        }
        else {
          count++;
        }
      }
    }
    if (count === 0)
      return { error: 'No Floor cells found; trim_to_floor cannot run.' };

    const bbox = computeRingBbox(ring, width, height);
    if (!bbox)
      return { error: 'No Floor cells found; trim_to_floor cannot run.' };

    cropGridInPlace(grid, bbox);
  }
}

function computeFloorDilation(
  grid: RoleGrid,
  width: number,
  height: number,
  k: number,
): Uint8Array {
  const ring = new Uint8Array(width * height);
  // Seed from any cell that is part of the intentional level: every role
  // except Wall and Void counts (Floor, Surface, Stairs, Doors, Decorations,
  // Vaults). This ensures lake/lava interiors and decorations are kept even
  // though they're not Floor.
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const role = grid[y][x].role;
      if (role !== 'Wall' && role !== 'Void')
        ring[y * width + x] = 1;
    }
  }
  if (k <= 0)
    return ring;

  // Iterative 8-connected dilation: each pass expands the ring by one tile.
  let current = ring;
  for (let iter = 0; iter < k; iter++) {
    const next = new Uint8Array(current);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (current[y * width + x])
          continue;
        for (let dy = -1; dy <= 1 && !next[y * width + x]; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0)
              continue;
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || nx >= width || ny < 0 || ny >= height)
              continue;
            if (current[ny * width + nx]) {
              next[y * width + x] = 1;
              break;
            }
          }
        }
      }
    }
    current = next;
  }
  return current;
}

interface Bbox {
  maxX: number;
  maxY: number;
  minX: number;
  minY: number;
}

function computeRingBbox(ring: Uint8Array, width: number, height: number): Bbox | null {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!ring[y * width + x])
        continue;
      if (x < minX)
        minX = x;
      if (x > maxX)
        maxX = x;
      if (y < minY)
        minY = y;
      if (y > maxY)
        maxY = y;
    }
  }
  if (maxX < 0)
    return null;
  return { maxX, maxY, minX, minY };
}

function cropGridInPlace(grid: RoleGrid, bbox: Bbox): void {
  const cropped: RoleGrid = [];
  for (let y = bbox.minY; y <= bbox.maxY; y++) {
    cropped.push(grid[y].slice(bbox.minX, bbox.maxX + 1));
  }
  grid.length = 0;
  for (const row of cropped)
    grid.push(row);
}
