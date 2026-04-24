import type { ComponentDef } from '@pierre/ecs/component-store';

import { asNumber, asObject, asString } from '@pierre/ecs/validation';

export interface Attributes {
  agi: number;
  con: number;
  dex: number;
  int: number;
  lck: number;
  per: number;
  str: number;
  wil: number;
}

export interface Fighter {
  attributes: Attributes;
  blocksRemaining: number;
  classId?: string;
  gold: number;
  hp: number;
  hpRegenAccum: number;
  level: number;
  maxHp: number;
  maxMp: number;
  mp: number;
  mpRegenAccum: number;
  raceId: string;
  statGrowthCarry: Partial<Record<keyof Attributes, number>>;
  xp: number;
}

const ATTRIBUTE_KEYS: (keyof Attributes)[] = ['str', 'dex', 'int', 'con', 'agi', 'wil', 'per', 'lck'];

function parseAttributes(raw: unknown, label: string): Attributes {
  const p = asObject(raw, label);
  const attrs = {} as Record<string, number>;
  for (const key of ATTRIBUTE_KEYS) {
    attrs[key] = asNumber(p[key], `${label}.${key}`);
  }
  return attrs as unknown as Attributes;
}

function parseGrowthCarry(raw: unknown, label: string): Partial<Record<keyof Attributes, number>> {
  if (raw == null)
    return {};
  const p = asObject(raw, label);
  const carry: Partial<Record<keyof Attributes, number>> = {};
  for (const key of ATTRIBUTE_KEYS) {
    if (p[key] != null)
      carry[key] = asNumber(p[key], `${label}.${key}`);
  }
  return carry;
}

export const FighterDef: ComponentDef<Fighter> = {
  name: 'fighters',
  requires: ['position', 'renderables'],
  serialize: v => structuredClone(v),
  deserialize(raw, label) {
    const p = asObject(raw, label);
    return {
      attributes: parseAttributes(p.attributes, `${label}.attributes`),
      blocksRemaining: p.blocksRemaining == null ? 0 : asNumber(p.blocksRemaining, `${label}.blocksRemaining`),
      classId: p.classId == null ? undefined : asString(p.classId, `${label}.classId`),
      gold: p.gold == null ? 0 : asNumber(p.gold, `${label}.gold`),
      hp: asNumber(p.hp, `${label}.hp`),
      hpRegenAccum: p.hpRegenAccum == null ? 0 : asNumber(p.hpRegenAccum, `${label}.hpRegenAccum`),
      level: p.level == null ? 1 : asNumber(p.level, `${label}.level`),
      maxHp: asNumber(p.maxHp, `${label}.maxHp`),
      maxMp: asNumber(p.maxMp, `${label}.maxMp`),
      mp: asNumber(p.mp, `${label}.mp`),
      mpRegenAccum: p.mpRegenAccum == null ? 0 : asNumber(p.mpRegenAccum, `${label}.mpRegenAccum`),
      raceId: asString(p.raceId, `${label}.raceId`),
      statGrowthCarry: parseGrowthCarry(p.statGrowthCarry, `${label}.statGrowthCarry`),
      xp: p.xp == null ? 0 : asNumber(p.xp, `${label}.xp`),
    };
  },
};
