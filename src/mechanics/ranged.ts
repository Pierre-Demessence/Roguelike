import {
  MAX_THROW_ACCURACY,
  MIN_THROW_ACCURACY,
  THROW_ACCURACY_BASE,
  THROW_ACCURACY_PER_DEX_MOD,
} from '@/config/constants';

export const RANGED_WEAPON_TAG = 'weapon.ranged';

export function hasRangedTag(spriteTags: readonly string[] | undefined): boolean {
  return !!spriteTags?.includes(RANGED_WEAPON_TAG);
}

/**
 * Ranged accuracy: same shape as throw accuracy, but distance falloff is per-weapon
 * (mechanical crossbows: low; bows: medium; slingshots: high).
 */
export function computeRangedAccuracy(
  dexMod: number,
  distance: number,
  accuracyBonus: number,
  falloffPerTile: number,
): number {
  const raw = THROW_ACCURACY_BASE
    + dexMod * THROW_ACCURACY_PER_DEX_MOD
    + accuracyBonus
    - distance * falloffPerTile;
  return Math.min(MAX_THROW_ACCURACY, Math.max(MIN_THROW_ACCURACY, raw));
}
