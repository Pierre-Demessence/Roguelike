import type { Generator, GeneratorContext } from '../generator';
import type { Role } from '../roles';

interface CellularAutomataParams {
  fillProbability: number;
  /** 4-8 rule: a floor cell becomes wall if neighbours < floorThreshold. */
  floorThreshold?: number;
  iterations: number;
  /** 4-8 rule: a wall cell becomes floor if neighbours >= wallThreshold. */
  wallThreshold?: number;
}

/**
 * Classic cellular automata cave generator.
 * Uses the 4-8 rule with defaults tuned for organic cave shapes.
 */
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
        // Border is always wall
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
  }
}
