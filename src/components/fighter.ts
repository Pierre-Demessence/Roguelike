import type { ComponentDef } from '@/ecs/component-store';
import { asNumber, asObject } from '@/ecs/validation';

export interface Attributes {
  str: number;
  dex: number;
  int: number;
}

export interface Fighter {
  maxHp: number;
  hp: number;
  maxMp: number;
  mp: number;
  baseAc: number;
  baseEv: number;
  attributes?: Attributes;
  damageDice?: number;
  damageSides?: number;
  damageBonus?: number;
  accuracyBonus?: number;
}

function parseAttributes(raw: unknown, label: string): Attributes {
  const p = asObject(raw, label);
  return {
    str: asNumber(p.str, `${label}.str`),
    dex: asNumber(p.dex, `${label}.dex`),
    int: asNumber(p.int, `${label}.int`),
  };
}

export const FighterDef: ComponentDef<Fighter> = {
  name: 'fighters',
  requires: ['positions', 'renderables'],
  serialize: (v) => structuredClone(v),
  deserialize(raw, label) {
    const p = asObject(raw, label);
    return {
      maxHp: asNumber(p.maxHp, `${label}.maxHp`),
      hp: asNumber(p.hp, `${label}.hp`),
      maxMp: asNumber(p.maxMp, `${label}.maxMp`),
      mp: asNumber(p.mp, `${label}.mp`),
      baseAc: asNumber(p.baseAc, `${label}.baseAc`),
      baseEv: asNumber(p.baseEv, `${label}.baseEv`),
      attributes: p.attributes ? parseAttributes(p.attributes, `${label}.attributes`) : undefined,
      damageDice: p.damageDice == null ? undefined : asNumber(p.damageDice, `${label}.damageDice`),
      damageSides: p.damageSides == null ? undefined : asNumber(p.damageSides, `${label}.damageSides`),
      damageBonus: p.damageBonus == null ? undefined : asNumber(p.damageBonus, `${label}.damageBonus`),
      accuracyBonus: p.accuracyBonus == null ? undefined : asNumber(p.accuracyBonus, `${label}.accuracyBonus`),
    };
  },
};
