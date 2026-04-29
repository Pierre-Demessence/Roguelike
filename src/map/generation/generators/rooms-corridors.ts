import type { Generator, GeneratorContext } from '../generator';
import type { Role, RoleCell } from '../roles';

interface Rect {
  x1: number;
  x2: number;
  y1: number;
  y2: number;
}

interface RoomsCorridorsOptions {
  maxRooms: number;
  roomMaxSize: number;
  roomMinSize: number;
}

export class RoomsCorridorsGenerator implements Generator {
  readonly id = 'rooms_corridors';
  readonly contract = {
    produces: ['Wall', 'Floor'] as Role[],
    writeMode: 'paint-fresh' as const,
    writes: ['Wall', 'Floor'] as Role[],
  };

  private options: RoomsCorridorsOptions;
  /** Collected room rectangles, exposed for tests and L5 populators. */
  rooms: Rect[] = [];

  constructor(options: RoomsCorridorsOptions) {
    this.options = options;
  }

  run(ctx: GeneratorContext): void {
    const { grid, height, rng, width } = ctx;
    const { maxRooms, roomMaxSize, roomMinSize } = this.options;
    this.rooms = [];

    for (let i = 0; i < maxRooms * 10; i++) {
      if (this.rooms.length >= maxRooms)
        break;
      const w = randomInt(rng, roomMinSize, roomMaxSize);
      const h = randomInt(rng, roomMinSize, roomMaxSize);
      const rx = randomInt(rng, 1, width - w - 1);
      const ry = randomInt(rng, 1, height - h - 1);
      const newRoom: Rect = { x1: rx, x2: rx + w, y1: ry, y2: ry + h };

      if (this.rooms.some(other => rectsIntersect(newRoom, other)))
        continue;

      carveRoom(grid, newRoom);
      if (this.rooms.length > 0) {
        const prevCenter = rectCenter(this.rooms.at(-1)!);
        const newCenter = rectCenter(newRoom);
        if (rng() < 0.5) {
          carveHorizontalTunnel(grid, prevCenter.x, newCenter.x, prevCenter.y);
          carveVerticalTunnel(grid, prevCenter.y, newCenter.y, newCenter.x);
        }
        else {
          carveVerticalTunnel(grid, prevCenter.y, newCenter.y, prevCenter.x);
          carveHorizontalTunnel(grid, prevCenter.x, newCenter.x, newCenter.y);
        }
      }
      this.rooms.push(newRoom);
    }

    if (this.rooms.length === 0) {
      const fallback: Rect = {
        x1: Math.floor(width / 2) - 4,
        x2: Math.floor(width / 2) + 4,
        y1: Math.floor(height / 2) - 4,
        y2: Math.floor(height / 2) + 4,
      };
      carveRoom(grid, fallback);
      this.rooms.push(fallback);
    }
  }
}

function randomInt(rng: () => number, min: number, max: number): number {
  return Math.floor(rng() * (max - min + 1)) + min;
}

function rectCenter(rect: Rect): { x: number; y: number } {
  return {
    x: Math.floor((rect.x1 + rect.x2) / 2),
    y: Math.floor((rect.y1 + rect.y2) / 2),
  };
}

function rectsIntersect(a: Rect, b: Rect): boolean {
  return a.x1 <= b.x2 && a.x2 >= b.x1 && a.y1 <= b.y2 && a.y2 >= b.y1;
}

function carveRoom(grid: RoleCell[][], room: Rect): void {
  for (let y = room.y1 + 1; y < room.y2; y++) {
    for (let x = room.x1 + 1; x < room.x2; x++) {
      grid[y][x] = { role: 'Floor' };
    }
  }
}

function carveHorizontalTunnel(grid: RoleCell[][], x1: number, x2: number, y: number): void {
  for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++) {
    grid[y][x] = { role: 'Floor' };
  }
}

function carveVerticalTunnel(grid: RoleCell[][], y1: number, y2: number, x: number): void {
  for (let y = Math.min(y1, y2); y <= Math.max(y1, y2); y++) {
    grid[y][x] = { role: 'Floor' };
  }
}
