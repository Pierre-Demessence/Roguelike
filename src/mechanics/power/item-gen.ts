import type { RandomFn } from '@pierre/ecs/modules/rng';

import type { EquipmentSlot } from '@/components/equipment';
import type { Enchantment } from '@/types/enchantment';
import type { BaseType, BaseTypeCategory, Material } from '@/types/material';

import { getAllBaseTypes, getAllEnchantments, getAllMaterials } from '@/content/registry';
import { canApplyEnhancement, isEnchantmentAllowed } from '@/mechanics/item-modifiers';
import { isMaterialCompatible } from '@/types/material';

import { EMPTY_SLOT_WEIGHT, ENCHANT_PRIOR, ENHANCE_PRIOR, PREMIUM_FIT_SHARPNESS, premiumAllowance } from './encounter-tuning';
import { pBaseTypeMaterial, pModifiedBaseTypeMaterial } from './p';
import { poolForFloor, resolvedWeight } from './range-gating';

/**
 * Smart item generation for power-budgeted material items.
 *
 * `generateItemBase` preserves the lower-level base/material picker.
 * `generateItem` works in two stages. It picks the base type first, then the
 * material, enhancement and at most one named enchantment for that base,
 * spending a *premium*: the item's `P` above the same base type in its
 * baseline material. The floor caps the premium (`premiumAllowance`), so depth
 * gates materials, enchantments and `+N` through `P` alone.
 */

export interface GenerateItemBaseOptions {
  /**
   * Restrict to base types of a given category. If both `category`
   * and `slot` are provided, both must match.
   */
  readonly category?: BaseTypeCategory;
  /**
   * The floor number (not `D`). Used by `poolForFloor` to gate the
   * candidate base types and materials, and by `premiumAllowance`.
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
  /** Random source: a uniform value in `[0, 1)`. Gameplay passes a seeded stream. */
  readonly rng: RandomFn;
}

/**
 * What `generateItem` aims at. Give exactly one:
 * - `targetP`: an absolute item `P` (an enemy's slot). The base type is
 *   picked near it, then the premium fills the gap, capped by the floor's
 *   allowance.
 * - `premiumTarget`: a premium to spend (loot). The base type is picked by
 *   `spawnWeight` alone.
 */
export type GenerateItemOptions = Omit<GenerateItemBaseOptions, 'targetP'> & (
  | { readonly premiumTarget: number; readonly targetP?: undefined }
  | { readonly premiumTarget?: undefined; readonly targetP: number }
) & {
  /**
   * With `targetP`, let the result be "nothing" (`null`): an empty slot,
   * weighed against the base types by its fit to `targetP` as a `P = 0`
   * outcome.
   */
  readonly allowEmpty?: boolean;
};

export interface ItemPick {
  readonly baseTypeId: string;
  readonly materialId: string;
  /** Realized power of the pick: base type and material, plus enhancement and enchantment when `ModifiedItemPick`. */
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
  /** `P` above the same base type in its baseline material; negative for a worse material. */
  readonly premium: number;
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
  rng: RandomFn,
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
export function generateItemBase(options: GenerateItemBaseOptions): ItemPick | null {
  const { category, floorD, rng, slot, softness = DEFAULT_SOFTNESS, targetP, theme } = options;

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

/**
 * `P` of a base type in its baseline material, plain: the zero point of an
 * item's premium. The cheapest compatible baseline material counts; a base
 * with no compatible baseline (the club) uses its cheapest compatible
 * material.
 */
export function baselineP(base: BaseType): number {
  const compatible = getAllMaterials().filter(material => isMaterialCompatible(base, material));
  const baselines = compatible.filter(material => material.baseline);
  const pool = baselines.length > 0 ? baselines : compatible;
  if (pool.length === 0)
    return 0;
  return Math.min(...pool.map(material => pBaseTypeMaterial(base, material)));
}

/**
 * Most premium `base` can absorb on `floor`: the highest premium among its
 * candidates. Shields and accessories cannot always spend the whole allowance
 * (an accessory only has its enchantment), and a slot share that assumed they
 * could would leave the budget unspent.
 */
export function premiumCapacity(base: BaseType, floor: number, theme?: string): number {
  const materials = poolForFloor(getAllMaterials(), floor, theme);
  const premiums = candidatesForBase(base, materials, floor, theme).map(candidate => candidate.premium);
  return Math.max(0, ...premiums);
}

export function maxEnhancementForFloor(floorD: number): number {
  return Math.min(9, Math.max(1, Math.ceil(Math.max(1, Math.floor(floorD)) / 2)));
}

interface ItemCandidate {
  readonly enchantment: Enchantment | null;
  readonly enhancement?: number;
  readonly material: Material;
  readonly P: number;
  readonly premium: number;
  /** Prior weight: material `spawnWeight` times the enhancement and enchantment shares. */
  readonly prior: number;
}

interface PriorOption<T> {
  readonly option: T;
  readonly weight: number;
}

/**
 * Enchantment options with a fixed prior share: "no enchantment" weighs
 * `1 - ENCHANT_PRIOR`, and the allowed enchantments split `ENCHANT_PRIOR` by
 * `spawnWeight`, so their number does not move the enchanted share. An
 * accessory has no intrinsic stats, so it must be enchanted: the enchantments
 * split the whole weight. Nothing is enchanted while the allowance is 0.
 */
function enchantmentOptions(base: BaseType, allowance: number, floor: number, theme?: string): PriorOption<Enchantment | null>[] {
  const mustEnchant = base.category === 'accessory';
  if (allowance <= 0)
    return mustEnchant ? [] : [{ option: null, weight: 1 }];

  const allowed = poolForFloor(getAllEnchantments(), floor, theme)
    .filter(enchantment => isEnchantmentAllowed(enchantment, base));
  const total = allowed.reduce((sum, enchantment) => sum + resolvedWeight(enchantment), 0);
  const share = mustEnchant ? 1 : ENCHANT_PRIOR;
  const options: PriorOption<Enchantment | null>[] = allowed.map(enchantment => ({
    option: enchantment,
    weight: share * resolvedWeight(enchantment) / total,
  }));
  if (!mustEnchant)
    options.unshift({ option: null, weight: allowed.length > 0 ? 1 - ENCHANT_PRIOR : 1 });
  return options;
}

/** Enhancement options with the same fixed-share rule as `enchantmentOptions`. */
function enhancementOptions(base: BaseType, material: Material, allowance: number, floor: number): PriorOption<number | undefined>[] {
  if (allowance <= 0)
    return [{ option: undefined, weight: 1 }];
  const levels: number[] = [];
  for (let level = 1; level <= maxEnhancementForFloor(floor); level++) {
    if (canApplyEnhancement(base, material, level))
      levels.push(level);
  }
  if (levels.length === 0)
    return [{ option: undefined, weight: 1 }];
  return [
    { option: undefined, weight: 1 - ENHANCE_PRIOR },
    ...levels.map(level => ({ option: level, weight: ENHANCE_PRIOR / levels.length })),
  ];
}

/** Every (material, enhancement, enchantment) for `base` whose premium fits the floor's allowance. */
function candidatesForBase(base: BaseType, materials: readonly Material[], floor: number, theme: string | undefined): ItemCandidate[] {
  const allowance = premiumAllowance(floor);
  const baseline = baselineP(base);
  const enchantments = enchantmentOptions(base, allowance, floor, theme);
  const candidates: ItemCandidate[] = [];
  for (const material of materials) {
    if (!isMaterialCompatible(base, material))
      continue;
    const materialWeight = resolvedWeight(material);
    for (const { option: enhancement, weight: enhancementWeight } of enhancementOptions(base, material, allowance, floor)) {
      for (const { option: enchantment, weight: enchantmentWeight } of enchantments) {
        const P = pModifiedBaseTypeMaterial(base, material, enhancement, enchantment ? [enchantment] : []);
        const premium = P - baseline;
        if (premium > allowance)
          continue;
        candidates.push({
          enchantment,
          enhancement,
          material,
          P,
          premium,
          prior: materialWeight * enhancementWeight * enchantmentWeight,
        });
      }
    }
  }
  return candidates;
}

interface BaseEntry {
  readonly base: BaseType | null;
  readonly baseline: number;
  readonly weight: number;
}

export function generateItem(options: GenerateItemOptions): ModifiedItemPick | null {
  const { allowEmpty = false, category, floorD: floor, premiumTarget, rng, slot, softness = DEFAULT_SOFTNESS, targetP, theme } = options;

  const materials = poolForFloor(getAllMaterials(), floor, theme);
  if (materials.length === 0)
    return null;

  // Stage 1: the base type, by `spawnWeight` and, for an absolute target, by how close its baseline is.
  const entries: BaseEntry[] = [];
  for (const base of poolForFloor(getAllBaseTypes(), floor, theme)) {
    if (category !== undefined && base.category !== category)
      continue;
    if (slot !== undefined && base.slot !== slot)
      continue;
    const baseline = baselineP(base);
    const closeness = targetP === undefined ? 1 : fit(targetP, baseline, softness);
    entries.push({ base, baseline, weight: resolvedWeight(base) * closeness });
  }
  if (allowEmpty && targetP !== undefined)
    entries.push({ base: null, baseline: 0, weight: EMPTY_SLOT_WEIGHT * fit(targetP, 0, softness) });

  // A base with no affordable candidate (an accessory on floor 1) drops out and the base stage is redrawn.
  while (true) {
    const chosen = weightedPick(entries, entries.map(entry => entry.weight), rng);
    if (chosen === null || chosen.base === null)
      return null;

    const candidates = candidatesForBase(chosen.base, materials, floor, theme);
    if (candidates.length === 0) {
      entries.splice(entries.indexOf(chosen), 1);
      continue;
    }

    // Stage 2: material, enhancement and enchantment, fit to the premium to spend.
    const wanted = premiumTarget ?? Math.min(premiumAllowance(floor), Math.max(0, (targetP ?? 0) - chosen.baseline));
    const picked = weightedPick(candidates, candidates.map(c => c.prior * fit(wanted, c.premium, softness) ** PREMIUM_FIT_SHARPNESS), rng);
    if (picked === null)
      return null;
    return {
      baseTypeId: chosen.base.id,
      enchantmentIds: picked.enchantment ? [picked.enchantment.id] : [],
      enhancement: picked.enhancement,
      materialId: picked.material.id,
      P: picked.P,
      premium: picked.premium,
      slack: (targetP ?? chosen.baseline + wanted) - picked.P,
    };
  }
}
