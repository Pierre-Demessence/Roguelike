import type { Point } from '@pierre/ecs/modules/grid-based';
import type { RandomFn } from '@pierre/ecs/modules/rng';

import {
  BASE_THROW_RANGE,
  MAX_THROW_ACCURACY,
  MIN_THROW_ACCURACY,
  MIN_THROW_RANGE,
  THROW_ACCURACY_BASE,
  THROW_ACCURACY_LOSS_PER_TILE,
  THROW_ACCURACY_PER_DEX_MOD,
} from '@/config/constants';

export function computeThrowRange(strMod: number): number {
  return Math.max(MIN_THROW_RANGE, BASE_THROW_RANGE + strMod);
}

export function computeThrowAccuracy(dexMod: number, distance: number): number {
  const raw = THROW_ACCURACY_BASE + dexMod * THROW_ACCURACY_PER_DEX_MOD - distance * THROW_ACCURACY_LOSS_PER_TILE;
  return Math.min(MAX_THROW_ACCURACY, Math.max(MIN_THROW_ACCURACY, raw));
}

export interface ThrowLandingResult {
  accurate: boolean;
  x: number;
  y: number;
}

/**
 * Resolve where a thrown item actually lands after STR shortfall and DEX accuracy.
 * A blocked end tile (a wall can end the line of sight) moves the landing back to the last open tile.
 * @param trajectory Full Bresenham line from origin to target (includes origin).
 * @param distance Chebyshev distance from origin to target.
 * @param maxRange Computed max throw range for the thrower.
 * @param dexMod Thrower's DEX modifier.
 * @param isBlocked Callback to check if a tile is blocked for item landing.
 * @param rng Random source for the shortfall, accuracy and deflection rolls.
 */
export function resolveThrowLanding(
  trajectory: Point[],
  distance: number,
  maxRange: number,
  dexMod: number,
  isBlocked: (x: number, y: number) => boolean,
  rng: RandomFn,
): ThrowLandingResult {
  // STR shortfall: near max range, item may fall short
  let resolvedIndex = trajectory.length - 1;
  if (distance >= maxRange - 1 && trajectory.length > 2) {
    const shortfallChance = distance >= maxRange ? 0.5 : 0.25;
    if (rng() < shortfallChance) {
      resolvedIndex = Math.max(1, resolvedIndex - 1);
    }
  }

  // A wall can end the line of sight; the item stops on the last open tile before it.
  while (resolvedIndex > 0 && isBlocked(trajectory[resolvedIndex]!.x, trajectory[resolvedIndex]!.y)) {
    resolvedIndex--;
  }

  let resolved = trajectory[resolvedIndex]!;

  // DEX accuracy check
  const accuracy = computeThrowAccuracy(dexMod, distance);
  const accurate = rng() * 100 < accuracy;

  if (!accurate) {
    // Cardinal-only deflection: diagonals excluded for simpler trajectory reasoning
    const offsets: Point[] = [
      { x: resolved.x - 1, y: resolved.y },
      { x: resolved.x + 1, y: resolved.y },
      { x: resolved.x, y: resolved.y - 1 },
      { x: resolved.x, y: resolved.y + 1 },
    ];
    const validOffsets = offsets.filter(p => !isBlocked(p.x, p.y));
    if (validOffsets.length > 0) {
      resolved = validOffsets[Math.floor(rng() * validOffsets.length)]!;
    }
    // If all neighbors blocked, item stays at resolved tile
  }

  return { accurate, x: resolved.x, y: resolved.y };
}
