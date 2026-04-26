import type { Attributes } from '@/components/fighter';
import type { Gated } from '@/mechanics/power/range-gating';

export interface ClassRestriction {
  classIds: string[];
  mode: 'include' | 'exclude';
}

export interface WeightedStatGrowth {
  disparity: number;
  excludedStats: Array<keyof Attributes>;
  pointsPerLevel: number;
}

export interface Race extends Gated {
  id: string;
  name: string;
  baseHp: number;
  baseHpRegen: number;
  baseMp: number;
  baseMpRegen: number;
  baseStats: Attributes;
  canHaveEquipment?: boolean;
  canHaveInventory?: boolean;
  classRestriction: ClassRestriction;
  fgColor: string;
  glyph: string;
  hpGrowth: number;
  mpGrowth: number;
  playable: boolean;
  /**
   * Optional power adjustment for racial traits that can't be priced via
   * stat arithmetic (e.g. Troll regen beyond baseHpRegen, Elf darkvision,
   * innate resistances). Defaults to 0.
   * See docs/gamedesign/power-budget.md §1.4.
   */
  powerModifier?: number;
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

export function canRaceHaveInventory(race: Race): boolean {
  return race.canHaveInventory !== false;
}

export function canRaceHaveEquipment(race: Race): boolean {
  return canRaceHaveInventory(race) && race.canHaveEquipment !== false;
}

export function isClassAllowed(race: Race, classId: string | undefined): boolean {
  if (classId === undefined)
    return !requiresClass(race);
  return isClassAllowedByRestriction(race.classRestriction, classId);
}

export function getValidClassIds(race: Race, allClassIds: string[]): string[] {
  return allClassIds.filter(id => isClassAllowedByRestriction(race.classRestriction, id));
}
