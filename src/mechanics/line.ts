import type { GameMap } from '@/map/game-map';

export interface Point {
  x: number;
  y: number;
}

export function bresenhamLine(x0: number, y0: number, x1: number, y1: number): Point[] {
  const points: Point[] = [];

  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;

  let cx = x0;
  let cy = y0;

  while (true) {
    points.push({ x: cx, y: cy });
    if (cx === x1 && cy === y1)
      break;

    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      cx += sx;
    }
    if (e2 < dx) {
      err += dx;
      cy += sy;
    }
  }

  return points;
}

export function hasLineOfSight(map: GameMap, x0: number, y0: number, x1: number, y1: number): boolean {
  const line = bresenhamLine(x0, y0, x1, y1);

  // Skip origin and destination — only check intermediate tiles
  for (let i = 1; i < line.length - 1; i++) {
    const { x, y } = line[i];
    if (!map.isInBounds(x, y) || map.blocksSight(x, y))
      return false;
  }

  return true;
}
