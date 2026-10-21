import type { RandomFn } from '@pierre/ecs/modules/rng';

import type { Race } from '@/types/race';

import { attributesAtLevel } from '@/mechanics/progression';

import { GROWTH_EPSILON, jitter, MAX_MONSTER_LVL, RACE_FRACTION } from './encounter-tuning';
import { pAttrsDelta, pBaseRace } from './p';

export interface MonsterLevelResult {
  readonly actualRaceP: number;
  readonly level: number;
}

/**
 * `P` a monster of `race` carries at `level` before gear: the race term plus
 * the attributes it has gained since level 1 (`attributesAtLevel`, the same
 * growth a player gets).
 */
export function monsterRaceP(race: Race, level: number): number {
  return pBaseRace(race, level) + pAttrsDelta(attributesAtLevel(race, level), race);
}

/**
 * Solve for the integer level whose `monsterRaceP(race, level)` is closest
 * to `raceTargetP`. Growth is near-linear (attribute points are rounded per
 * level), so the closed form on the level 1 to 2 step lands within a level of
 * the answer; the neighbours of that estimate are then compared.
 *
 * Zero-growth races (or races already too strong for the target) return
 * `level = 1`; the caller should fold the unspent race share into the
 * equipment budget.
 */
export function solveMonsterLevel(race: Race, raceTargetP: number): MonsterLevelResult {
  const baseP = monsterRaceP(race, 1);
  const growthP = monsterRaceP(race, 2) - baseP;

  if (growthP < GROWTH_EPSILON || raceTargetP <= baseP) {
    return { actualRaceP: baseP, level: 1 };
  }

  const estimate = 1 + Math.round((raceTargetP - baseP) / growthP);
  let best: MonsterLevelResult = { actualRaceP: baseP, level: 1 };
  let bestDistance = Infinity;
  for (let level = estimate - 1; level <= estimate + 1; level++) {
    const clamped = Math.max(1, Math.min(MAX_MONSTER_LVL, level));
    const actualRaceP = monsterRaceP(race, clamped);
    const distance = Math.abs(actualRaceP - raceTargetP);
    if (distance < bestDistance) {
      best = { actualRaceP, level: clamped };
      bestDistance = distance;
    }
  }
  return best;
}

export interface MonsterSize {
  /** Budget for the gear the monster carries. */
  readonly equipBudget: number;
  readonly level: number;
}

/**
 * Size a monster of `race` for a floor whose difficulty is `floorD`: the level
 * comes from the unjittered `floorD`, so it does not wobble with the roll, and
 * `VARIANCE` applies to the gear budget only.
 */
export function sizeMonster(race: Race, floorD: number, rng: RandomFn): MonsterSize {
  const { actualRaceP, level } = solveMonsterLevel(race, RACE_FRACTION * floorD);
  return { equipBudget: jitter(Math.max(0, floorD - actualRaceP), rng), level };
}
