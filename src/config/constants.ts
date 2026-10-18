import type { EntityId } from '@/components';
import type { Attributes } from '@/components/fighter';

/**
 * Sentinel for "no entity yet" (e.g. the player before a game starts). Not a valid
 * engine id: never pass it to a world.
 */
export const NO_ENTITY = -1 as EntityId;

/** Size of each map cell in pixels (width and height). */
export const TILE_SIZE = 32;

// --- Combat & attribute constants ---

export const MIN_STAT = 1;
export const MIN_DAMAGE = 1;

export const BASE_HIT_CHANCE = 50;
export const HIT_CHANCE_PER_POINT = 2.5;
export const MIN_HIT_CHANCE = 5;
export const MAX_HIT_CHANCE = 100;

export const CRIT_PER_DEX = 0.5;
export const CRIT_PER_LCK = 0.25;
export const DEFAULT_CRIT_MULTIPLIER = 2;

export const BASE_FOV_RADIUS = 10;

// --- Dual wield constants ---

export const DUAL_WIELD_MAIN_PENALTY = -2;
export const DUAL_WIELD_OFF_PENALTY = -4;

// --- Regeneration constants ---

export const HP_REGEN_PER_CON = 0.015;
export const MP_REGEN_PER_INT = 0.015;

// --- Throw constants ---

export const BASE_THROW_RANGE = 5;
export const MIN_THROW_RANGE = 1;
export const THROW_ACCURACY_BASE = 95;
export const THROW_ACCURACY_PER_DEX_MOD = 3;
export const THROW_ACCURACY_LOSS_PER_TILE = 10;
export const MIN_THROW_ACCURACY = 5;
export const MAX_THROW_ACCURACY = 99;
export const DEFAULT_THROW_DICE = 1;
export const DEFAULT_THROW_SIDES = 2;

// --- Character progression constants ---

export const XP_TO_LEVEL_BASE = 100;
export const XP_TO_LEVEL_GROWTH = 50;
export const XP_REWARD_BASE = 25;
export const XP_REWARD_PER_TARGET_LEVEL = 25;

export const LEVEL_UP_ATTRIBUTE_POINTS = 6;
export const LEVEL_UP_WEIGHT_DISPARITY = 1;
export const LEVEL_UP_EXCLUDED_STATS = ['lck', 'per'] satisfies readonly (keyof Attributes)[];
