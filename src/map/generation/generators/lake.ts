import type { Generator, GeneratorContext } from '../generator';
import type { Role } from '../roles';

import { shuffle } from '@pierre/ecs/modules/rng';

interface LakeParams {
  sizeRatio: number;
  surface: string;
}

/**
 * Flood-fills a contiguous patch of Floor cells with the Surface role,
 * using the given variant (e.g. 'lava', 'water', 'chasm').
 */
export class LakeGenerator implements Generator {
  readonly id = 'lake';
  readonly contract = {
    produces: [] as Role[],
    readBase: ['Floor'] as Role[],
    requires: ['Floor'] as Role[],
    writeMode: 'overlay' as const,
    writes: ['Surface'] as Role[],
  };

  private params: LakeParams;

  constructor(params: LakeParams) {
    this.params = params;
  }

  run(ctx: GeneratorContext): void | { error: string } {
    const { grid, height, rng, width } = ctx;
    const { sizeRatio, surface } = this.params;

    // Count floor cells
    const floorCells: { x: number; y: number }[] = [];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (grid[y][x].role === 'Floor')
          floorCells.push({ x, y });
      }
    }

    if (floorCells.length === 0)
      return;

    const target = Math.max(1, Math.floor(floorCells.length * sizeRatio));

    // Pick a random floor cell as seed
    const seedIndex = Math.floor(rng() * floorCells.length);
    const seed = floorCells[seedIndex];

    // Flood fill from seed, preferring chaotic expansion
    const visited = new Uint8Array(width * height);
    const lake: { x: number; y: number }[] = [seed];
    visited[seed.y * width + seed.x] = 1;
    const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]];

    // Shuffled BFS for organic shape
    for (let i = 0; i < lake.length && lake.length < target; i++) {
      const { x, y } = lake[i];
      const shuffled = shuffle(dirs.slice(), rng);
      for (const [dx, dy] of shuffled) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || nx >= width || ny < 0 || ny >= height)
          continue;
        if (visited[ny * width + nx])
          continue;
        if (grid[ny][nx].role !== 'Floor')
          continue;
        visited[ny * width + nx] = 1;
        lake.push({ x: nx, y: ny });
        if (lake.length >= target)
          break;
      }
    }

    // Erode lake: keep only cells whose 4-neighbours are all Floor (or already lake).
    // This guarantees a 1-cell floor shore between the lake and any wall, and ensures
    // the spawn-search never lands on a lake cell that touches a wall.
    const lakeSet = new Set(lake.map(c => c.y * width + c.x));
    const eroded = lake.filter(({ x, y }) => {
      for (const [dx, dy] of dirs) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || nx >= width || ny < 0 || ny >= height)
          return false;
        const role = grid[ny][nx].role;
        if (role !== 'Floor' && !lakeSet.has(ny * width + nx))
          return false;
      }
      return true;
    });

    // Lake invariant for blob47-partial-rotate sprites: every liquid cell must
    // produce a covered 8-neighbor mask. Two-pass smoothing on the eroded set:
    //   1. Concave fill: any Floor cell with two adjacent cardinals already in
    //      the lake gets promoted (when promoting is safe — all 4 cardinals
    //      must be Floor or in the lake, preserving the 1-cell shore).
    //      This eliminates 4-cards-1-corner, 4-cards-2-corners, and
    //      3-cards-1-corner cases by filling the missing corners.
    //   2. Kill isolated: any liquid cell with 0 cardinal liquid neighbours is
    //      removed (the only uncovered remaining case after concave fill).
    const lakeMap = new Set(eroded.map(c => c.y * width + c.x));
    const inBounds = (x: number, y: number) => x >= 0 && x < width && y >= 0 && y < height;
    const isFloorOrLake = (x: number, y: number) => {
      if (!inBounds(x, y))
        return false;
      if (lakeMap.has(y * width + x))
        return true;
      return grid[y][x].role === 'Floor';
    };
    const cornerPairs: [number, number, number, number][] = [
      [0, -1, 1, 0], // N + E (corner NE)
      [1, 0, 0, 1], // E + S (corner SE)
      [0, 1, -1, 0], // S + W (corner SW)
      [-1, 0, 0, -1], // W + N (corner NW)
    ];

    let changed = true;
    while (changed) {
      changed = false;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const k = y * width + x;
          if (lakeMap.has(k))
            continue;
          if (grid[y][x].role !== 'Floor')
            continue;
          let promote = false;
          for (const [dx1, dy1, dx2, dy2] of cornerPairs) {
            const k1 = (y + dy1) * width + (x + dx1);
            const k2 = (y + dy2) * width + (x + dx2);
            if (lakeMap.has(k1) && lakeMap.has(k2)) {
              promote = true;
              break;
            }
          }
          if (!promote)
            continue;
          let safe = true;
          for (const [dx, dy] of dirs) {
            if (!isFloorOrLake(x + dx, y + dy)) {
              safe = false;
              break;
            }
          }
          if (safe) {
            lakeMap.add(k);
            changed = true;
          }
        }
      }
    }

    let killed = true;
    while (killed) {
      killed = false;
      for (const k of [...lakeMap]) {
        const x = k % width;
        const y = Math.floor(k / width);
        let cards = 0;
        for (const [dx, dy] of dirs) {
          if (lakeMap.has((y + dy) * width + (x + dx)))
            cards++;
        }
        if (cards === 0) {
          lakeMap.delete(k);
          killed = true;
        }
      }
    }

    // Write Surface cells
    for (const k of lakeMap) {
      const x = k % width;
      const y = Math.floor(k / width);
      grid[y][x] = { role: 'Surface', variant: surface };
    }
  }
}
