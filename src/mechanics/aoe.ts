import type { Point } from '@pierre/ecs/modules/grid-based';

import type { GameMap } from '@/map/game-map';

import { bresenhamLine } from '@pierre/ecs/modules/grid-based';

export type AoEShape
  = | { type: 'single' }
    | { type: 'radius'; radius: number }
    | { type: 'cone'; angle: number; length: number }
    | { type: 'line'; maxLength?: number; stopAtBlocking?: boolean }
    | { type: 'cross'; arm: number }
    | { type: 'square'; size: number }
    | { type: 'custom'; getTiles: (target: Point, origin?: Point) => Point[] };

export interface Bounds {
  height: number;
  width: number;
}

function inBounds(x: number, y: number, bounds?: Bounds): boolean {
  if (!bounds)
    return true;
  return x >= 0 && x < bounds.width && y >= 0 && y < bounds.height;
}

export function singleTile(target: Point): Point[] {
  return [{ x: target.x, y: target.y }];
}

export function radiusTiles(center: Point, radius: number, bounds?: Bounds): Point[] {
  const tiles: Point[] = [];
  const r2 = radius * radius;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy > r2)
        continue;
      const x = center.x + dx;
      const y = center.y + dy;
      if (inBounds(x, y, bounds))
        tiles.push({ x, y });
    }
  }
  return tiles;
}

export function coneTiles(origin: Point, target: Point, angle: number, length: number, bounds?: Bounds): Point[] {
  if (origin.x === target.x && origin.y === target.y)
    return [];

  const dirX = target.x - origin.x;
  const dirY = target.y - origin.y;
  const dirAngle = Math.atan2(dirY, dirX);
  const halfAngle = (angle / 2) * (Math.PI / 180);
  const l2 = length * length;

  const tiles: Point[] = [];
  for (let dy = -length; dy <= length; dy++) {
    for (let dx = -length; dx <= length; dx++) {
      if (dx === 0 && dy === 0)
        continue;
      const dist2 = dx * dx + dy * dy;
      if (dist2 > l2)
        continue;

      const tileAngle = Math.atan2(dy, dx);
      let angleDiff = Math.abs(tileAngle - dirAngle);
      if (angleDiff > Math.PI)
        angleDiff = 2 * Math.PI - angleDiff;

      if (angleDiff > halfAngle)
        continue;

      const x = origin.x + dx;
      const y = origin.y + dy;
      if (inBounds(x, y, bounds))
        tiles.push({ x, y });
    }
  }
  return tiles;
}

export function lineTiles(
  origin: Point,
  target: Point,
  maxLength?: number,
  stopAtBlocking?: boolean,
  map?: GameMap,
): Point[] {
  const line = bresenhamLine(origin.x, origin.y, target.x, target.y);
  // Skip the origin tile
  const tiles: Point[] = [];
  for (let i = 1; i < line.length; i++) {
    if (maxLength !== undefined && tiles.length >= maxLength)
      break;

    const p = line[i];
    tiles.push(p);

    if (stopAtBlocking && map && map.blocksSight(p.x, p.y))
      break;
  }
  return tiles;
}

export function crossTiles(center: Point, arm: number, bounds?: Bounds): Point[] {
  const tiles: Point[] = [{ x: center.x, y: center.y }];
  const dirs: [number, number][] = [[0, -1], [0, 1], [-1, 0], [1, 0]];
  for (const [dx, dy] of dirs) {
    for (let i = 1; i <= arm; i++) {
      const x = center.x + dx * i;
      const y = center.y + dy * i;
      if (inBounds(x, y, bounds))
        tiles.push({ x, y });
    }
  }
  return tiles;
}

export function squareTiles(center: Point, size: number, bounds?: Bounds): Point[] {
  const half = Math.floor(size / 2);
  const tiles: Point[] = [];
  for (let dy = -half; dy <= half; dy++) {
    for (let dx = -half; dx <= half; dx++) {
      const x = center.x + dx;
      const y = center.y + dy;
      if (inBounds(x, y, bounds))
        tiles.push({ x, y });
    }
  }
  return tiles;
}

export function computeAffectedTiles(
  shape: AoEShape,
  target: Point,
  origin?: Point,
  bounds?: Bounds,
  map?: GameMap,
): Point[] {
  switch (shape.type) {
    case 'single':
      return singleTile(target);
    case 'radius':
      return radiusTiles(target, shape.radius, bounds);
    case 'cone':
      if (!origin)
        return [];
      return coneTiles(origin, target, shape.angle, shape.length, bounds);
    case 'line':
      if (!origin)
        return [];
      return lineTiles(origin, target, shape.maxLength, shape.stopAtBlocking, map);
    case 'cross':
      return crossTiles(target, shape.arm, bounds);
    case 'square':
      return squareTiles(target, shape.size, bounds);
    case 'custom':
      return shape.getTiles(target, origin);
  }
}
