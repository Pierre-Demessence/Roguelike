import type { Generator, GeneratorContext } from '../generator';
import type { Role } from '../roles';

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
      const shuffled = dirs.slice().sort(() => rng() - 0.5);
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

    // Write Surface cells
    for (const cell of eroded) {
      grid[cell.y][cell.x] = { role: 'Surface', variant: surface };
    }
  }
}
