import type { Race } from '@/types/race';

import { GROWTH_EPSILON, MAX_MONSTER_LVL } from './encounter-tuning';
import { pBaseRace } from './p';

export interface MonsterLevelResult {
  readonly actualRaceP: number;
  readonly level: number;
}

/**
 * Solve closed-form for the integer level whose `pBaseRace(race, level)`
 * is closest to `raceTargetP`. Since `pBaseRace` is linear in `level`,
 * the solution is exact up to integer rounding (±½ × growthP).
 *
 * Zero-growth races (or races already too strong for the target) return
 * `level = 1`; the caller should fold the unspent race share into the
 * equipment budget.
 */
export function solveMonsterLevel(race: Race, raceTargetP: number): MonsterLevelResult {
  const baseP = pBaseRace(race, 1);
  const growthP = pBaseRace(race, 2) - baseP;

  if (growthP < GROWTH_EPSILON || raceTargetP <= baseP) {
    return { actualRaceP: baseP, level: 1 };
  }

  const raw = 1 + Math.round((raceTargetP - baseP) / growthP);
  const level = Math.max(1, Math.min(MAX_MONSTER_LVL, raw));
  return { actualRaceP: pBaseRace(race, level), level };
}
