import type { Point } from '@pierre/ecs/modules/grid-based';

import type { EntityId } from '@/components';
import type { WeaponStats } from '@/components/equipment';
import type { World } from '@/game/world';
import type { AttackOptions, CombatStats } from '@/mechanics/combat';

import { bresenhamLine } from '@pierre/ecs/modules/grid-based';

import { computeCombatStats, computeHitChance, withWeapon } from '@/mechanics/combat';

export const RANGED_WEAPON_TAG = 'weapon.ranged';

export function hasRangedTag(spriteTags: readonly string[] | undefined): boolean {
  return !!spriteTags?.includes(RANGED_WEAPON_TAG);
}

function chebyshev(a: Point, b: Point): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

/**
 * Strict friendly fire: a shot hits the FIRST fighter along the line, whoever was targeted.
 * The trajectory includes its origin, which is skipped.
 */
export function findFirstFighterOnLine(world: World, trajectory: readonly Point[]): { id: EntityId; x: number; y: number } | undefined {
  for (let i = 1; i < trajectory.length; i++) {
    const p = trajectory[i]!;
    const blockerId = world.getBlockingAt(p.x, p.y);
    if (blockerId !== undefined && world.fighters.get(blockerId))
      return { id: blockerId, x: p.x, y: p.y };
  }
  return undefined;
}

export interface RangedShotPreparation {
  attackerStats: CombatStats;
  defenderStats: CombatStats;
  hitChance: number;
  options: AttackOptions;
}

/**
 * The single source of ranged accuracy: the melee hit check against the defender's evasion,
 * minus the weapon's per-tile falloff (hit-chance points) at `distance` to the fighter hit.
 * Damage uses DEX instead of STR.
 */
export function prepareRangedShot(
  world: World,
  attackerId: EntityId,
  defenderId: EntityId,
  weapon: WeaponStats,
  distance: number,
): RangedShotPreparation {
  const attackerStats: CombatStats = {
    ...withWeapon(computeCombatStats(world, attackerId), weapon),
    isDualWielding: false,
    offHandWeapon: null,
  };
  const defenderStats = computeCombatStats(world, defenderId);
  const options: AttackOptions = {
    damageMod: attackerStats.dexMod,
    hitChancePenalty: distance * (weapon.accuracyFalloffPerTile ?? 0),
  };
  const hitChance = computeHitChance(attackerStats.accuracy, defenderStats.evasion, options.hitChancePenalty);
  return { attackerStats, defenderStats, hitChance, options };
}

/** What the targeting tooltip shows: the hit chance of the shot the resolver would take, or null if no visible fighter is on the line. */
export function previewRangedShot(
  world: World,
  origin: Point,
  attackerId: EntityId,
  weapon: WeaponStats,
  target: Point,
  isVisible: (x: number, y: number) => boolean,
): { hitChance: number; targetName: string } | null {
  const hit = findFirstFighterOnLine(world, bresenhamLine(origin.x, origin.y, target.x, target.y));
  if (!hit || !isVisible(hit.x, hit.y))
    return null;
  const { hitChance } = prepareRangedShot(world, attackerId, hit.id, weapon, chebyshev(origin, hit));
  return { hitChance, targetName: world.renderables.get(hit.id)?.name ?? '?' };
}
