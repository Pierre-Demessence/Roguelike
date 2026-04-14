import { MIN_STAT } from '@/config/constants';

export type DiceDisplayMode = 'dice' | 'range';

export function rollDice(count: number, sides: number): number {
  let total = 0;
  for (let i = 0; i < count; i++) {
    total += Math.floor(Math.random() * sides) + 1;
  }
  return total;
}

export function roll1d20(): number {
  return rollDice(1, 20);
}

export function attributeModifier(stat: number): number {
  return stat - 10;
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
