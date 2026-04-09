import type { ItemEffect } from '../components/item';
import type { Equippable } from '../components/equipment';
import type { Attributes } from '../components/fighter';
import type { AI } from '../components/ai';

export interface ItemTemplate {
  id: string;
  glyph: string;
  fgColor: string;
  name: string;
  item?: { effect: ItemEffect };
  equippable?: Equippable;
}

export interface EnemyTemplate {
  id: string;
  glyph: string;
  fgColor: string;
  name: string;
  attributes: Attributes;
  baseHp: number;
  hpPerStr: number;
  baseAc: number;
  baseEv: number;
  damageDice: number;
  damageSides: number;
  aiType: AI['type'];
}
