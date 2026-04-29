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
    // Pick a floor cell deterministically from the seeded rng.
    // Scan row-major, collect eligible cells, pick one.
    const floorCells: { x: number; y: number }[] = [];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (grid[y][x].role === 'Floor') {
          floorCells.push({ x, y });
        }
      }
    }
    if (floorCells.length === 0)
      return;
    const index = Math.floor(rng() * floorCells.length);
    const cell = floorCells[index];
    grid[cell.y][cell.x] = { role: 'StairsDown' };
  }
}
