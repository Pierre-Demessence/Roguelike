import type { Generator, GeneratorContext } from '../generator';
import type { Role } from '../roles';

export class PlaceStairsGenerator implements Generator {
  readonly id = 'place_stairs';
  readonly contract = {
    produces: ['StairsDown'] as Role[],
    readBase: ['Floor'] as Role[],
    requires: ['Floor'] as Role[],
    writeMode: 'overlay' as const,
    writes: ['StairsDown'] as Role[],
  };

  run(ctx: GeneratorContext): void {
    const { grid, height, rng, width } = ctx;

    // Find spawn point (first Floor in row-major order) and BFS from it
    let spawn: { x: number; y: number } | null = null;
    for (let y = 0; y < height && !spawn; y++) {
      for (let x = 0; x < width && !spawn; x++) {
        if (grid[y][x].role === 'Floor')
          spawn = { x, y };
      }
    }

    if (!spawn)
      return;

    // BFS from spawn to find reachable Floor cells
    const visited = new Uint8Array(width * height);
    const queue: { x: number; y: number }[] = [spawn];
    visited[spawn.y * width + spawn.x] = 1;
    const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    const reachable: { x: number; y: number }[] = [spawn];

    while (queue.length > 0) {
      const { x, y } = queue.shift()!;
      for (const [dx, dy] of dirs) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || nx >= width || ny < 0 || ny >= height)
          continue;
        if (visited[ny * width + nx])
          continue;
        if (grid[ny][nx].role !== 'Floor')
          continue;
        visited[ny * width + nx] = 1;
        queue.push({ x: nx, y: ny });
        reachable.push({ x: nx, y: ny });
      }
    }

    if (reachable.length === 0)
      return;

    const index = Math.floor(rng() * reachable.length);
    const cell = reachable[index];
    grid[cell.y][cell.x] = { role: 'StairsDown' };
  }
}
