import type { GameMap } from '@/map/game-map';
import type { TargetingConfig, TargetValidity } from '@/types/targeting';

import { bresenhamLine, hasLineOfSight } from '@pierre/ecs/modules/grid-based';

import { computeAffectedTiles } from '@/mechanics/aoe';
import { autoPathOverlay, targetingAoETiles, targetingState, targetingTrajectory } from '@/ui/store';

export function enterTargetingMode(config: TargetingConfig): void {
  targetingState.value = config;
  targetingTrajectory.value = [];
  targetingAoETiles.value = [];
  autoPathOverlay.value = [];
}

export function cancelTargeting(): void {
  const config = targetingState.peek();
  if (!config)
    return;
  config.onCancel();
  targetingState.value = null;
  targetingTrajectory.value = [];
  targetingAoETiles.value = [];
}

// Chebyshev distance — matches roguelike 8-directional grid movement
function chebyshevDistance(x0: number, y0: number, x1: number, y1: number): number {
  return Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
}

export function validateTarget(x: number, y: number, map: GameMap): TargetValidity {
  const config = targetingState.peek();
  if (!config)
    return { reason: 'Not in targeting mode', valid: false };

  if (!map.isInBounds(x, y))
    return { reason: 'Out of bounds', valid: false };

  if (config.origin) {
    const dist = chebyshevDistance(config.origin.x, config.origin.y, x, y);

    if (config.maxRange !== undefined && dist > config.maxRange)
      return { reason: 'Too far', valid: false };

    if (config.minRange !== undefined && dist < config.minRange)
      return { reason: 'Too close', valid: false };

    if (config.requiresLOS && !hasLineOfSight(map, config.origin.x, config.origin.y, x, y))
      return { reason: 'No line of sight', valid: false };
  }

  if (config.validate) {
    try {
      const custom = config.validate(x, y);
      if (!custom.valid)
        return custom;
    }
    catch {
      return { reason: 'Validation error', valid: false };
    }
  }

  return { valid: true };
}

export function confirmTarget(x: number, y: number, map: GameMap): void {
  const config = targetingState.peek();
  if (!config)
    return;

  const validity = validateTarget(x, y, map);
  if (!validity.valid)
    return;

  const shape = config.aoeShape ?? { type: 'single' as const };
  const affected = computeAffectedTiles(
    shape,
    { x, y },
    config.origin,
    { height: map.height, width: map.width },
    map,
  );

  config.onConfirm({ x, y }, affected);
  targetingState.value = null;
  targetingTrajectory.value = [];
  targetingAoETiles.value = [];
}

export function updateTargetingHover(x: number, y: number, map: GameMap): void {
  const config = targetingState.peek();
  if (!config)
    return;

  if (config.origin) {
    const shouldShowTrajectory = config.showTrajectory ?? !!config.origin;
    if (shouldShowTrajectory) {
      targetingTrajectory.value = bresenhamLine(config.origin.x, config.origin.y, x, y);
    }
    else {
      targetingTrajectory.value = [];
    }
  }
  else {
    targetingTrajectory.value = [];
  }

  const shape = config.aoeShape;
  const shouldShowAoE = config.showAoEPreview ?? !!shape;
  if (shouldShowAoE && shape) {
    targetingAoETiles.value = computeAffectedTiles(
      shape,
      { x, y },
      config.origin,
      { height: map.height, width: map.width },
      map,
    );
  }
  else {
    targetingAoETiles.value = [];
  }
}
