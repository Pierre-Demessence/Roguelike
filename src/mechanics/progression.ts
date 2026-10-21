import type { EventBus } from '@pierre/ecs/event-bus';

import type { EntityId } from '@/components';
import type { Attributes, Fighter } from '@/components/fighter';
import type { World } from '@/game/world';
import type { GameEvent } from '@/types/events';
import type { Race } from '@/types/race';

import {
  LEVEL_UP_ATTRIBUTE_POINTS,
  LEVEL_UP_EXCLUDED_STATS,
  LEVEL_UP_WEIGHT_DISPARITY,
  XP_REWARD_BASE,
  XP_REWARD_PER_TARGET_LEVEL,
  XP_TO_LEVEL_BASE,
  XP_TO_LEVEL_GROWTH,
} from '@/config/constants';
import { deriveMaxHp, deriveMaxMp } from '@/content/builders';
import { getRace } from '@/content/registry';
import { getEffectiveMaxima } from '@/mechanics/effective-attributes';

const ATTRIBUTE_KEYS: Array<keyof Attributes> = ['str', 'dex', 'int', 'con', 'agi', 'wil', 'per', 'lck'];

export interface LevelUpResult {
  gainedLevels: number;
  gainedStats: Partial<Record<keyof Attributes, number>>;
}

export function xpRequiredForNextLevel(level: number): number {
  const clampedLevel = Math.max(1, Math.floor(level));
  return Math.max(1, XP_TO_LEVEL_BASE + (clampedLevel - 1) * XP_TO_LEVEL_GROWTH);
}

export function xpRewardForKill(targetLevel: number): number {
  const clampedLevel = Math.max(1, Math.floor(targetLevel));
  return XP_REWARD_BASE + (clampedLevel - 1) * XP_REWARD_PER_TARGET_LEVEL;
}

function hasExplicitStatGrowth(race: Race): boolean {
  return ATTRIBUTE_KEYS.some(key => race.statGrowth[key] != null);
}

function computeWeightedRawGrowth(race: Race): Partial<Record<keyof Attributes, number>> {
  const pointsPerLevel = Math.max(0, Math.floor(race.weightedStatGrowth?.pointsPerLevel ?? LEVEL_UP_ATTRIBUTE_POINTS));
  if (pointsPerLevel === 0)
    return {};

  const disparity = Math.max(0, race.weightedStatGrowth?.disparity ?? LEVEL_UP_WEIGHT_DISPARITY);
  const excludedStats = new Set<keyof Attributes>((race.weightedStatGrowth?.excludedStats ?? [...LEVEL_UP_EXCLUDED_STATS]));

  const weightedKeys = ATTRIBUTE_KEYS.filter(key => !excludedStats.has(key) && race.baseStats[key] > 0);
  if (weightedKeys.length === 0)
    return {};

  const weightedBases = weightedKeys.map(key => race.baseStats[key] ** disparity);
  const totalWeight = weightedBases.reduce((sum, value) => sum + value, 0);
  if (totalWeight <= 0)
    return {};

  const rawGrowth: Partial<Record<keyof Attributes, number>> = {};
  for (let index = 0; index < weightedKeys.length; index++) {
    const key = weightedKeys[index]!;
    rawGrowth[key] = (weightedBases[index]! / totalWeight) * pointsPerLevel;
  }
  return rawGrowth;
}

function computeRawGrowth(race: Race): Partial<Record<keyof Attributes, number>> {
  if (hasExplicitStatGrowth(race)) {
    const growth: Partial<Record<keyof Attributes, number>> = {};
    for (const key of ATTRIBUTE_KEYS) {
      const value = race.statGrowth[key];
      if (value != null)
        growth[key] = Math.max(0, value);
    }
    return growth;
  }
  return computeWeightedRawGrowth(race);
}

function applyAttributeGrowth(fighter: Pick<Fighter, 'attributes' | 'statGrowthCarry'>, rawGrowth: Partial<Record<keyof Attributes, number>>): Partial<Record<keyof Attributes, number>> {
  interface WorkingStat {
    carry: number;
    gain: number;
    key: keyof Attributes;
  }

  const totalPoints = Math.max(0, Math.round(ATTRIBUTE_KEYS.reduce((sum, key) => sum + Math.max(0, rawGrowth[key] ?? 0), 0)));
  const working: WorkingStat[] = ATTRIBUTE_KEYS
    .filter((key) => {
      const delta = Math.max(0, rawGrowth[key] ?? 0);
      const carry = fighter.statGrowthCarry[key] ?? 0;
      return delta > 0 || carry !== 0;
    })
    .map((key) => {
      const delta = Math.max(0, rawGrowth[key] ?? 0);
      const withCarry = (fighter.statGrowthCarry[key] ?? 0) + delta;
      const gain = Math.max(0, Math.trunc(withCarry));
      return {
        carry: withCarry - gain,
        gain,
        key,
      };
    });

  let allocatedPoints = working.reduce((sum, entry) => sum + entry.gain, 0);
  let remaining = totalPoints - allocatedPoints;

  if (remaining > 0 && working.length > 0) {
    const ranked = [...working].sort((a, b) => {
      if (b.carry !== a.carry)
        return b.carry - a.carry;
      return ATTRIBUTE_KEYS.indexOf(a.key) - ATTRIBUTE_KEYS.indexOf(b.key);
    });

    let index = 0;
    while (remaining > 0) {
      const entry = ranked[index % ranked.length]!;
      entry.gain += 1;
      entry.carry -= 1;
      remaining -= 1;
      index += 1;
    }
  }
  else if (remaining < 0 && working.length > 0) {
    const ranked = [...working].sort((a, b) => {
      if (a.carry !== b.carry)
        return a.carry - b.carry;
      return ATTRIBUTE_KEYS.indexOf(a.key) - ATTRIBUTE_KEYS.indexOf(b.key);
    });

    let index = 0;
    while (remaining < 0 && ranked.some(entry => entry.gain > 0)) {
      const entry = ranked[index % ranked.length]!;
      if (entry.gain > 0) {
        entry.gain -= 1;
        entry.carry += 1;
        remaining += 1;
      }
      index += 1;
    }
  }

  const gainedStats: Partial<Record<keyof Attributes, number>> = {};

  for (const key of ATTRIBUTE_KEYS) {
    const entry = working.find(item => item.key === key);
    const carry = entry?.carry ?? 0;
    const gain = entry?.gain ?? 0;

    if (Math.abs(carry) <= Number.EPSILON)
      delete fighter.statGrowthCarry[key];
    else
      fighter.statGrowthCarry[key] = carry;

    if (gain > 0) {
      fighter.attributes[key] += gain;
      gainedStats[key] = gain;
    }
  }

  allocatedPoints = Object.values(gainedStats).reduce((sum, value) => sum + (value ?? 0), 0);
  if (totalPoints > 0 && allocatedPoints !== totalPoints) {
    const fallbackKey = ATTRIBUTE_KEYS.find(key => (rawGrowth[key] ?? 0) > 0);
    const delta = totalPoints - allocatedPoints;
    if (fallbackKey && delta > 0) {
      fighter.attributes[fallbackKey] += delta;
      gainedStats[fallbackKey] = (gainedStats[fallbackKey] ?? 0) + delta;
    }
  }

  return gainedStats;
}

/**
 * Attributes a member of `race` holds after levelling from 1 to `level`,
 * replaying the same growth a player gets (carry included). Monsters spawn
 * with these, so a level-N monster and a level-N player of one race match.
 */
export function attributesAtLevel(race: Race, level: number): Attributes {
  const fighter = { attributes: { ...race.baseStats }, statGrowthCarry: {} };
  const rawGrowth = computeRawGrowth(race);
  for (let current = 1; current < level; current++) {
    applyAttributeGrowth(fighter, rawGrowth);
  }
  return fighter.attributes;
}

function aggregateStats(
  target: Partial<Record<keyof Attributes, number>>,
  source: Partial<Record<keyof Attributes, number>>,
): void {
  for (const key of ATTRIBUTE_KEYS) {
    const delta = source[key] ?? 0;
    if (delta <= 0)
      continue;
    target[key] = (target[key] ?? 0) + delta;
  }
}

function projectGainResult(level: number, xp: number, amount: number): { level: number; xp: number } {
  let projectedLevel = Math.max(1, Math.floor(level));
  let projectedXp = Math.max(0, xp) + amount;

  while (projectedXp >= xpRequiredForNextLevel(projectedLevel)) {
    projectedXp -= xpRequiredForNextLevel(projectedLevel);
    projectedLevel += 1;
  }

  return { level: projectedLevel, xp: projectedXp };
}

function emitExperienceGained(
  world: World,
  events: EventBus<GameEvent>,
  entityId: EntityId,
  amount: number,
  totalXp: number,
  levelForThreshold: number,
): void {
  events.emit({
    amount,
    entityId,
    entityName: world.renderables.get(entityId)?.name ?? '?',
    isPlayer: world.players.has(entityId),
    totalXp,
    type: 'ExperienceGained',
    xpToNextLevel: xpRequiredForNextLevel(levelForThreshold),
  });
}

function applyLevelUp(world: World, events: EventBus<GameEvent>, entityId: EntityId, fighter: Fighter, race: Race): Partial<Record<keyof Attributes, number>> {
  const previousLevel = fighter.level;
  const before = getEffectiveMaxima(world, entityId);

  fighter.level += 1;
  const gainedStats = applyAttributeGrowth(fighter, computeRawGrowth(race));

  fighter.maxHp = deriveMaxHp(fighter.raceId, fighter.attributes, fighter.level);
  fighter.maxMp = deriveMaxMp(fighter.raceId, fighter.attributes, fighter.level);

  const after = getEffectiveMaxima(world, entityId);
  fighter.hp = Math.min(after.maxHp, fighter.hp + Math.max(0, after.maxHp - before.maxHp));
  fighter.mp = Math.min(after.maxMp, fighter.mp + Math.max(0, after.maxMp - before.maxMp));

  events.emit({
    entityId,
    entityName: world.renderables.get(entityId)?.name ?? '?',
    gainedStats,
    isPlayer: world.players.has(entityId),
    newLevel: fighter.level,
    previousLevel,
    type: 'EntityLeveledUp',
  });

  return gainedStats;
}

export function grantExperience(
  world: World,
  events: EventBus<GameEvent>,
  entityId: EntityId,
  amount: number,
): LevelUpResult {
  const fighter = world.fighters.get(entityId);
  if (!fighter || amount <= 0) {
    return { gainedLevels: 0, gainedStats: {} };
  }

  const projected = projectGainResult(fighter.level, fighter.xp, amount);
  fighter.xp += amount;
  emitExperienceGained(world, events, entityId, amount, projected.xp, projected.level);

  const race = getRace(fighter.raceId);
  const gainedStats: Partial<Record<keyof Attributes, number>> = {};
  let gainedLevels = 0;

  while (fighter.xp >= xpRequiredForNextLevel(fighter.level)) {
    fighter.xp -= xpRequiredForNextLevel(fighter.level);
    const leveledStats = applyLevelUp(world, events, entityId, fighter, race);
    aggregateStats(gainedStats, leveledStats);
    gainedLevels += 1;
  }

  return { gainedLevels, gainedStats };
}

export function awardKillExperience(
  world: World,
  events: EventBus<GameEvent>,
  killerId: EntityId,
  targetId: EntityId,
): LevelUpResult {
  if (killerId === targetId) {
    return { gainedLevels: 0, gainedStats: {} };
  }

  const killer = world.fighters.get(killerId);
  const target = world.fighters.get(targetId);
  if (!killer || !target || world.dead.has(killerId)) {
    return { gainedLevels: 0, gainedStats: {} };
  }

  return grantExperience(world, events, killerId, xpRewardForKill(target.level));
}
