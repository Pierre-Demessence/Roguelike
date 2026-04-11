import type { Attributes } from '@/components/fighter';
import type { ItemEffect } from '@/components/item';
import type { EntityTemplate } from '@/ecs/template';

import { EquipmentSlot } from '@/components/equipment';
import { RenderOrder } from '@/components/renderable';
import { attributeModifier } from '@/mechanics/dice';

const HP_PER_STR = 4;
const HP_PER_STR_PLAYER = 5;
const MP_PER_INT = 5;

interface EnemyInput {
  id: string;
  name: string;
  aiType: string;
  attributes: Attributes;
  baseAc: number;
  baseEv: number;
  baseHp: number;
  damageDice: number;
  damageSides: number;
  fgColor: string;
  glyph: string;
}

/** Build an enemy template — maxHp is computed from baseHp plus STR modifier × HP_PER_STR. */
export function enemy(input: EnemyInput): EntityTemplate {
  const strMod = attributeModifier(input.attributes.str);
  const maxHp = input.baseHp + strMod * HP_PER_STR;
  return {
    name: input.id,
    tags: ['blockers'],
    components: {
      ais: { type: input.aiType },
      renderables: { name: input.name, fgColor: input.fgColor, glyph: input.glyph, renderOrder: RenderOrder.Actor },
      fighters: {
        accuracyBonus: 0,
        attributes: input.attributes,
        baseAc: input.baseAc,
        baseEv: input.baseEv,
        damageBonus: 0,
        damageDice: input.damageDice,
        damageSides: input.damageSides,
        hp: maxHp,
        maxHp,
        maxMp: 0,
        mp: 0,
      },
    },
  };
}

interface PlayerInput {
  name: string;
  attributes: Attributes;
  baseEv: number;
  baseHp: number;
  baseMp: number;
  damageDice: number;
  damageSides: number;
  fgColor: string;
  glyph: string;
}

/** Build the player template — maxHp/maxMp derived from attributes with player-specific multipliers. */
export function player(input: PlayerInput): EntityTemplate {
  const strMod = attributeModifier(input.attributes.str);
  const intMod = attributeModifier(input.attributes.int);
  const maxHp = input.baseHp + strMod * HP_PER_STR_PLAYER;
  const maxMp = input.baseMp + intMod * MP_PER_INT;
  return {
    name: 'player',
    tags: ['players', 'blockers'],
    components: {
      inventories: { items: [] },
      renderables: { name: input.name, fgColor: input.fgColor, glyph: input.glyph, renderOrder: RenderOrder.Actor },
      equipments: {
        slots: {
          [EquipmentSlot.Body]: null,
          [EquipmentSlot.Feet]: null,
          [EquipmentSlot.Head]: null,
          [EquipmentSlot.MainHand]: null,
          [EquipmentSlot.OffHand]: null,
        },
      },
      fighters: {
        accuracyBonus: 0,
        attributes: input.attributes,
        baseAc: 0,
        baseEv: input.baseEv,
        damageBonus: 0,
        damageDice: input.damageDice,
        damageSides: input.damageSides,
        hp: maxHp,
        maxHp,
        maxMp,
        mp: maxMp,
      },
    },
  };
}

interface ConsumableInput {
  id: string;
  name: string;
  effect: ItemEffect;
  fgColor: string;
  glyph: string;
}

export function consumable(input: ConsumableInput): EntityTemplate {
  return {
    name: input.id,
    components: {
      items: { effect: input.effect },
      renderables: { name: input.name, fgColor: input.fgColor, glyph: input.glyph, renderOrder: RenderOrder.Item },
    },
  };
}

interface WeaponInput {
  id: string;
  name: string;
  accuracyBonus: number;
  damageDice: number;
  damageSides: number;
  fgColor: string;
  glyph: string;
  slot: EquipmentSlot;
}

export function weapon(input: WeaponInput): EntityTemplate {
  return {
    name: input.id,
    components: {
      equippables: { slot: input.slot, weaponStats: { accuracyBonus: input.accuracyBonus, damageDice: input.damageDice, damageSides: input.damageSides } },
      renderables: { name: input.name, fgColor: input.fgColor, glyph: input.glyph, renderOrder: RenderOrder.Item },
    },
  };
}

interface ArmorInput {
  id: string;
  name: string;
  acBonus: number;
  evBonus: number;
  fgColor: string;
  glyph: string;
  slot: EquipmentSlot;
}

export function armor(input: ArmorInput): EntityTemplate {
  return {
    name: input.id,
    components: {
      equippables: { armorStats: { acBonus: input.acBonus, evBonus: input.evBonus }, slot: input.slot },
      renderables: { name: input.name, fgColor: input.fgColor, glyph: input.glyph, renderOrder: RenderOrder.Item },
    },
  };
}
