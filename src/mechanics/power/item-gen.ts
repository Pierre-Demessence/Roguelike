import type { EquipmentSlot } from '@/components/equipment';
import type { Enchantment } from '@/types/enchantment';
import type { BaseType, BaseTypeCategory, Material } from '@/types/material';

import { getAllBaseTypes, getAllEnchantments, getAllMaterials } from '@/content/registry';
import { canApplyEnhancement, isEnchantmentAllowed } from '@/mechanics/item-modifiers';
import { isMaterialCompatible } from '@/types/material';

import { pBaseTypeMaterial, pModifiedBaseTypeMaterial } from './p';
import { poolForFloor, resolvedWeight } from './range-gating';

/**
 * Smart item generation for power-budgeted material items.
 *
 * `generateItemBase` preserves the lower-level base/material picker.
 * `generateItem` fits base type, material, enhancement, and at most one
 * named enchantment against the same target `P` axis.
 */

export interface GenerateItemOptions {
  /**
   * Restrict to base types of a given category. If both `category`
   * and `slot` are provided, both must match.
   */
  readonly category?: BaseTypeCategory;
  /**
   * Difficulty `D` of the current floor. Used by `poolForFloor` to
   * gate the candidate base types and materials.
   */
  readonly floorD: number;
  /**
   * Restrict to base types that occupy a given equipment slot. If
   * both `category` and `slot` are provided, both must match.
   */
  readonly slot?: EquipmentSlot;
  /**
   * Fraction of `|targetP|` (with a floor for tiny targets) at which
   * the fit-score is half-max. Lower = pickier (less variety, tighter
   * budget); higher = looser (more variety, more variance from
   * target). Default 0.20 — at 20 % off target, an item gets half the
   * lottery tickets of an exact match.
   */
  readonly softness?: number;
  /**
   * Target realized power. The picker prefers pairs whose `P` is
   * close to this value, weighted by `spawnWeight`.
   */
  readonly targetP: number;
  /**
   * Optional theme tag. Forwarded to `poolForFloor` on both axes.
   */
  readonly theme?: string;
  /**
   * Random source — defaults to `Math.random`. Inject for tests.
   * Must return a uniform value in `[0, 1)`.
   */
  readonly rng?: () => number;
}

export interface ItemPick {
  readonly baseTypeId: string;
  readonly materialId: string;
  /** Realized power of the picked pair (`pBaseTypeMaterial`). */
  readonly P: number;
  /**
   * `targetP - P`. Positive = under target (caller could spend more
   * P via enchants/+N once those exist); negative = over target.
   */
  readonly slack: number;
}

export interface ModifiedItemPick extends ItemPick {
  readonly enchantmentIds: string[];
  readonly enhancement?: number;
}

const DEFAULT_SOFTNESS = 0.20;
/** Floor on the absolute denominator so softness behaves at tiny targetP. */
const SOFTNESS_FLOOR = 1;

/**
 * Lorentzian fit score: `1 / (1 + (delta / scale)^2)`. At
 * `|delta| = scale`, score = 0.5. At `delta = 0`, score = 1. Score is
 * always in `(0, 1]` so every in-range pair retains a non-zero chance
 * of being picked, but far-from-target pairs get few tickets.
 */
function fit(targetP: number, p: number, softness: number): number {
  const scale = Math.max(SOFTNESS_FLOOR, Math.abs(targetP) * softness);
  const delta = (targetP - p) / scale;
  return 1 / (1 + delta * delta);
}

/**
 * Pick one entry from `entries` proportional to `weights`. Returns
 * `null` if total weight is non-positive.
 */
function weightedPick<T>(
  entries: readonly T[],
  weights: readonly number[],
  rng: () => number,
): null | T {
  let total = 0;
  for (const w of weights) total += w;
  if (total <= 0)
    return null;
  let r = rng() * total;
  for (let i = 0; i < entries.length; i++) {
    r -= weights[i];
    if (r < 0)
      return entries[i];
  }
  return entries.at(-1)!;
}

/**
 * Generate a single `(BaseType, Material)` pair fit to the requested
 * `targetP`, depth, and (optional) theme. Returns `null` when the
 * filtered pool yields no compatible pairs.
 */
export function generateItemBase(options: GenerateItemOptions): ItemPick | null {
  const { category, floorD, rng = Math.random, slot, softness = DEFAULT_SOFTNESS, targetP, theme } = options;

  const baseTypes = poolForFloor(getAllBaseTypes(), floorD, theme).filter((bt) => {
    if (category !== undefined && bt.category !== category)
      return false;
    if (slot !== undefined && bt.slot !== slot)
      return false;
    return true;
  });
  if (baseTypes.length === 0)
    return null;

  const materials = poolForFloor(getAllMaterials(), floorD, theme);
  if (materials.length === 0)
    return null;

  const pairs: { base: BaseType; material: Material; P: number; weight: number }[] = [];
  for (const base of baseTypes) {
    const baseWeight = resolvedWeight(base);
    if (baseWeight <= 0)
      continue;
    for (const material of materials) {
      if (!isMaterialCompatible(base, material))
        continue;
      const matWeight = resolvedWeight(material);
      if (matWeight <= 0)
        continue;
      const P = pBaseTypeMaterial(base, material);
      const fitScore = fit(targetP, P, softness);
      pairs.push({ base, material, P, weight: baseWeight * matWeight * fitScore });
    }
  }
  if (pairs.length === 0)
    return null;

  const picked = weightedPick(pairs, pairs.map(p => p.weight), rng);
  if (picked === null)
    return null;
  return {
    baseTypeId: picked.base.id,
    materialId: picked.material.id,
    P: picked.P,
    slack: targetP - picked.P,
  };
}

function enchantmentChoices(base: BaseType, floorD: number, theme?: string): readonly (Enchantment | null)[] {
  const allowed = poolForFloor(getAllEnchantments(), floorD, theme)
    .filter(enchantment => isEnchantmentAllowed(enchantment, base));
  return [null, ...allowed];
}

export function maxEnhancementForFloor(floorD: number): number {
  return Math.min(9, Math.max(1, Math.ceil(Math.max(1, Math.floor(floorD)) / 2)));
}

function enhancementChoices(base: BaseType, material: Material, floorD: number): readonly (number | undefined)[] {
  const choices: (number | undefined)[] = [undefined];
  const maxEnhancement = maxEnhancementForFloor(floorD);
  for (let enhancement = 1; enhancement <= maxEnhancement; enhancement++) {
    if (canApplyEnhancement(base, material, enhancement))
      choices.push(enhancement);
  }
  return choices;
}

export function generateItem(options: GenerateItemOptions): ModifiedItemPick | null {
  const { category, floorD, rng = Math.random, slot, softness = DEFAULT_SOFTNESS, targetP, theme } = options;

  const baseTypes = poolForFloor(getAllBaseTypes(), floorD, theme).filter((bt) => {
    if (category !== undefined && bt.category !== category)
      return false;
    if (slot !== undefined && bt.slot !== slot)
      return false;
    return true;
  });
  if (baseTypes.length === 0)
    return null;

  const materials = poolForFloor(getAllMaterials(), floorD, theme);
  if (materials.length === 0)
    return null;

  const candidates: { base: BaseType; enchantment: Enchantment | null; enhancement?: number; material: Material; P: number; weight: number }[] = [];
  for (const base of baseTypes) {
    const baseWeight = resolvedWeight(base);
    if (baseWeight <= 0)
      continue;
    for (const material of materials) {
      if (!isMaterialCompatible(base, material))
        continue;
      const matWeight = resolvedWeight(material);
      if (matWeight <= 0)
        continue;
      for (const enhancement of enhancementChoices(base, material, floorD)) {
        for (const enchantment of enchantmentChoices(base, floorD, theme)) {
          const enchantments = enchantment ? [enchantment] : [];
          const P = pModifiedBaseTypeMaterial(base, material, enhancement, enchantments);
          const fitScore = fit(targetP, P, softness);
          const enchantmentWeight = enchantment ? resolvedWeight(enchantment) : 1;
          candidates.push({
            base,
            enchantment,
            enhancement,
            material,
            P,
            weight: baseWeight * matWeight * enchantmentWeight * fitScore,
          });
        }
      }
    }
  }
  if (candidates.length === 0)
    return null;

  const picked = weightedPick(candidates, candidates.map(candidate => candidate.weight), rng);
  if (picked === null)
    return null;

  return {
    baseTypeId: picked.base.id,
    enchantmentIds: picked.enchantment ? [picked.enchantment.id] : [],
    enhancement: picked.enhancement,
    materialId: picked.material.id,
    P: picked.P,
    slack: targetP - picked.P,
  };
}
