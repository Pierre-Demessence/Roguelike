import type { RandomFn } from '@pierre/ecs/modules/rng';

import { MIN_STAT } from '@/config/constants';

export type DiceDisplayMode = 'dice' | 'range';

export function rollDice(count: number, sides: number, rng: RandomFn): number {
  let total = 0;
  for (let i = 0; i < count; i++) {
    total += Math.floor(rng() * sides) + 1;
  }
  return total;
}

/** The attribute value with no combat modifier; `P` prices attributes as the deviation from it. */
export const ATTRIBUTE_BASELINE = 10;

export function attributeModifier(stat: number): number {
  return stat - ATTRIBUTE_BASELINE;
}

export function clampStat(value: number): number {
  return Math.max(MIN_STAT, value);
}

export function formatDice(dice: number, sides: number, bonus: number, mode: DiceDisplayMode): string {
  if (mode === 'range') {
    const min = dice + bonus;
    const max = dice * sides + bonus;
    return `${min}–${max}`;
  }
  if (bonus === 0)
    return `${dice}d${sides}`;
  return `${dice}d${sides}${bonus > 0 ? '+' : ''}${bonus}`;
}
