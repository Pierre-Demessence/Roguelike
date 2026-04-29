import type { Generator, GeneratorContext } from '../generator';
import type { Role } from '../roles';

/**
 * V0 connectors: only verifies that stairs are reachable from spawn.
 * Does not carve — if unreachable, returns { error }.
 * L4 replaces this with a post-theme validation runner. See L4 plan.
 */
export class ConnectorsGenerator implements Generator {
  readonly id = 'connectors';
  readonly contract = {
    requires: ['Wall', 'Floor', 'StairsDown'] as Role[],
    writeMode: 'overlay' as const,
    writes: [] as Role[],
  };

  run(ctx: GeneratorContext): void | { error: string } {
    const { grid, height, width } = ctx;

    // Find spawn (first Floor cell in row-major order).
    let spawn: { x: number; y: number } | null = null;
    let stairs: { x: number; y: number } | null = null;
    for (let y = 0; y < height && (!spawn || !stairs); y++) {
      for (let x = 0; x < width && (!spawn || !stairs); x++) {
        if (!spawn && grid[y][x].role === 'Floor')
          spawn = { x, y };
        if (!stairs && grid[y][x].role === 'StairsDown')
          stairs = { x, y };
      }
    }

    if (!spawn)
      return { error: 'No Floor cell found for spawn.' };
    if (!stairs)
      return { error: 'No StairsDown cell found.' };

    // BFS from spawn to check stairs reachability.
    if (!bfsReachable(grid, width, height, spawn, stairs)) {
      return { error: 'Connectivity check failed: stairs unreachable from spawn.' };
    }
  }
}

function bfsReachable(
  grid: { role: string }[][],
  width: number,
  height: number,
  from: { x: number; y: number },
  to: { x: number; y: number },
): boolean {
  const visited = new Uint8Array(width * height);
  const queue: { x: number; y: number }[] = [from];
  visited[from.y * width + from.x] = 1;

  const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]];

  while (queue.length > 0) {
    const { x, y } = queue.shift()!;
    if (x === to.x && y === to.y)
      return true;

    for (const [dx, dy] of dirs) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || nx >= width || ny < 0 || ny >= height)
        continue;
      if (visited[ny * width + nx])
        continue;
      if (grid[ny][nx].role === 'Wall')
        continue;
      visited[ny * width + nx] = 1;
      queue.push({ x: nx, y: ny });
    }
  }
  return false;
}
