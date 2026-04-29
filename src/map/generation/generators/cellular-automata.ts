import type { Generator, GeneratorContext } from '../generator';
import type { Role } from '../roles';

interface CellularAutomataParams {
  fillProbability: number;
  floorThreshold?: number;
  iterations: number;
  wallThreshold?: number;
}

export class CellularAutomataGenerator implements Generator {
  readonly id = 'cellular_automata';
  readonly contract = {
    produces: ['Wall', 'Floor'] as Role[],
    writeMode: 'paint-fresh' as const,
    writes: ['Wall', 'Floor'] as Role[],
  };

  private params: Required<CellularAutomataParams>;

  constructor(params: CellularAutomataParams) {
    this.params = {
      fillProbability: params.fillProbability,
      floorThreshold: params.floorThreshold ?? 4,
      iterations: params.iterations,
      wallThreshold: params.wallThreshold ?? 5,
    };
  }

  run(ctx: GeneratorContext): void {
    const { grid, height, rng, width } = ctx;
    const { fillProbability, floorThreshold, iterations, wallThreshold } = this.params;

    // Initialize random fill
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
          grid[y][x] = { role: 'Wall' };
        }
        else {
          grid[y][x] = { role: rng() < fillProbability ? 'Floor' : 'Wall' };
        }
      }
    }

    // Smoothing iterations
    for (let iter = 0; iter < iterations; iter++) {
      const snapshot = grid.map(row => row.map(cell => cell.role));
      for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
          let neighbours = 0;
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              if ((dx !== 0 || dy !== 0) && snapshot[y + dy][x + dx] === 'Floor')
                neighbours++;
            }
          }

          if (snapshot[y][x] === 'Wall' && neighbours >= wallThreshold) {
            grid[y][x] = { role: 'Floor' };
          }
          else if (snapshot[y][x] === 'Floor' && neighbours < floorThreshold) {
            grid[y][x] = { role: 'Wall' };
          }
        }
      }
    }

    // Remove disconnected Floor pockets: keep only the largest component
    removeDisconnectedPockets(grid, width, height);
  }
}

function removeDisconnectedPockets(
  grid: { role: string }[][],
  width: number,
  height: number,
): void {
  const visited = new Uint8Array(width * height);
  const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const components: { x: number; y: number }[][] = [];

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      if (visited[y * width + x])
        continue;
      if (grid[y][x].role !== 'Floor')
        continue;

      const comp: { x: number; y: number }[] = [];
      const queue = [{ x, y }];
      visited[y * width + x] = 1;

      while (queue.length > 0) {
        const p = queue.shift()!;
        comp.push(p);
        for (const [dx, dy] of dirs) {
          const nx = p.x + dx;
          const ny = p.y + dy;
          if (nx < 0 || nx >= width || ny < 0 || ny >= height)
            continue;
          if (visited[ny * width + nx])
            continue;
          if (grid[ny][nx].role !== 'Floor')
            continue;
          visited[ny * width + nx] = 1;
          queue.push({ x: nx, y: ny });
        }
      }
      components.push(comp);
    }
  }

  if (components.length <= 1)
    return;
  components.sort((a, b) => b.length - a.length);
  for (let i = 1; i < components.length; i++) {
    for (const cell of components[i]) {
      grid[cell.y][cell.x] = { role: 'Wall' };
    }
  }
}
