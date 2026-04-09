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
