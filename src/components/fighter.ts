import type { ComponentDef } from '@/ecs/component-store';

import { asNumber, asObject } from '@/ecs/validation';

/** D&D-style ability scores — modifiers are derived via floor((stat − 10) / 2). */
export interface Attributes {
  dex: number;
  int: number;
  str: number;
}

/** Combat stats for an entity — AC (armor class) reduces damage taken, EV (evasion) is the target number for hit rolls. */
export interface Fighter {
  accuracyBonus?: number;
  attributes?: Attributes;
  baseAc: number;
  baseEv: number;
  damageBonus?: number;
  /** Number of dice to roll for unarmed damage (the N in NdS). */
  damageDice?: number;
  /** Sides per die for unarmed damage (the S in NdS). */
  damageSides?: number;
  hp: number;
  maxHp: number;
  maxMp: number;
  mp: number;
}

function parseAttributes(raw: unknown, label: string): Attributes {
  const p = asObject(raw, label);
  return {
    dex: asNumber(p.dex, `${label}.dex`),
    int: asNumber(p.int, `${label}.int`),
    str: asNumber(p.str, `${label}.str`),
  };
}

export const FighterDef: ComponentDef<Fighter> = {
  name: 'fighters',
  requires: ['positions', 'renderables'],
  serialize: v => structuredClone(v),
  deserialize(raw, label) {
    const p = asObject(raw, label);
    return {
      accuracyBonus: p.accuracyBonus == null ? undefined : asNumber(p.accuracyBonus, `${label}.accuracyBonus`),
      attributes: p.attributes ? parseAttributes(p.attributes, `${label}.attributes`) : undefined,
      baseAc: asNumber(p.baseAc, `${label}.baseAc`),
      baseEv: asNumber(p.baseEv, `${label}.baseEv`),
      damageBonus: p.damageBonus == null ? undefined : asNumber(p.damageBonus, `${label}.damageBonus`),
      damageDice: p.damageDice == null ? undefined : asNumber(p.damageDice, `${label}.damageDice`),
      damageSides: p.damageSides == null ? undefined : asNumber(p.damageSides, `${label}.damageSides`),
      hp: asNumber(p.hp, `${label}.hp`),
      maxHp: asNumber(p.maxHp, `${label}.maxHp`),
      maxMp: asNumber(p.maxMp, `${label}.maxMp`),
      mp: asNumber(p.mp, `${label}.mp`),
    };
  },
};
