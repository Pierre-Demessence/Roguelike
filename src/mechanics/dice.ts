import { MIN_STAT } from '@/config/constants';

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
