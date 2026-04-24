import type { Attributes } from '@/components/fighter';

export interface ClassRestriction {
  classIds: string[];
  mode: 'include' | 'exclude';
}

export interface WeightedStatGrowth {
  disparity: number;
  excludedStats: Array<keyof Attributes>;
  pointsPerLevel: number;
}

export interface Race {
  id: string;
  name: string;
  baseHp: number;
  baseHpRegen: number;
  baseMp: number;
  baseMpRegen: number;
  baseStats: Attributes;
  classRestriction: ClassRestriction;
  fgColor: string;
  glyph: string;
  hpGrowth: number;
  mpGrowth: number;
  playable: boolean;
  statGrowth: Partial<Record<keyof Attributes, number>>;
  weightedStatGrowth?: Partial<WeightedStatGrowth>;
}

function isClassAllowedByRestriction(restriction: ClassRestriction, classId: string): boolean {
  if (restriction.mode === 'include') {
    return restriction.classIds.includes(classId);
  }
  return !restriction.classIds.includes(classId);
}

export function requiresClass(race: Race): boolean {
  const r = race.classRestriction;
  return r.mode === 'exclude' || r.classIds.length > 0;
}

export function isClassAllowed(race: Race, classId: string | undefined): boolean {
  if (classId === undefined)
    return !requiresClass(race);
  return isClassAllowedByRestriction(race.classRestriction, classId);
}

export function getValidClassIds(race: Race, allClassIds: string[]): string[] {
  return allClassIds.filter(id => isClassAllowedByRestriction(race.classRestriction, id));
}
