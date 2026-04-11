import type { EntityTemplate } from '@/ecs/template';
import type { Attributes } from '@/components/fighter';
import type { ItemEffect } from '@/components/item';
import { EquipmentSlot } from '@/components/equipment';
import { RenderOrder } from '@/components/renderable';
import { attributeModifier } from '@/mechanics/dice';

const HP_PER_STR = 4;
const HP_PER_STR_PLAYER = 5;
const MP_PER_INT = 5;

interface EnemyInput {
  id: string;
  glyph: string;
  fgColor: string;
  name: string;
  attributes: Attributes;
  baseHp: number;
  baseAc: number;
  baseEv: number;
  damageDice: number;
  damageSides: number;
  aiType: string;
}

/** Build an enemy template — maxHp is computed from baseHp plus STR modifier × HP_PER_STR. */
export function enemy(input: EnemyInput): EntityTemplate {
  const strMod = attributeModifier(input.attributes.str);
  const maxHp = input.baseHp + strMod * HP_PER_STR;
  return {
    name: input.id,
    components: {
      renderables: { glyph: input.glyph, fgColor: input.fgColor, name: input.name, renderOrder: RenderOrder.Actor },
      fighters: {
        maxHp, hp: maxHp, maxMp: 0, mp: 0,
        baseAc: input.baseAc, baseEv: input.baseEv,
        attributes: input.attributes,
        damageDice: input.damageDice, damageSides: input.damageSides,
        damageBonus: 0, accuracyBonus: 0,
      },
      ais: { type: input.aiType },
    },
    tags: ['blockers'],
  };
}

interface PlayerInput {
  glyph: string;
  fgColor: string;
  name: string;
  attributes: Attributes;
  baseHp: number;
  baseMp: number;
  baseEv: number;
  damageDice: number;
  damageSides: number;
}

/** Build the player template — maxHp/maxMp derived from attributes with player-specific multipliers. */
export function player(input: PlayerInput): EntityTemplate {
  const strMod = attributeModifier(input.attributes.str);
  const intMod = attributeModifier(input.attributes.int);
  const maxHp = input.baseHp + strMod * HP_PER_STR_PLAYER;
  const maxMp = input.baseMp + intMod * MP_PER_INT;
  return {
    name: 'player',
    components: {
      renderables: { glyph: input.glyph, fgColor: input.fgColor, name: input.name, renderOrder: RenderOrder.Actor },
      fighters: {
        maxHp, hp: maxHp, maxMp, mp: maxMp,
        baseAc: 0, baseEv: input.baseEv,
        attributes: input.attributes,
        damageDice: input.damageDice, damageSides: input.damageSides,
        damageBonus: 0, accuracyBonus: 0,
      },
      inventories: { items: [] },
      equipments: {
        slots: {
          [EquipmentSlot.MainHand]: null, [EquipmentSlot.OffHand]: null,
          [EquipmentSlot.Body]: null, [EquipmentSlot.Head]: null,
          [EquipmentSlot.Feet]: null,
        },
      },
    },
    tags: ['players', 'blockers'],
  };
}

interface ConsumableInput {
  id: string;
  glyph: string;
  fgColor: string;
  name: string;
  effect: ItemEffect;
}

export function consumable(input: ConsumableInput): EntityTemplate {
  return {
    name: input.id,
    components: {
      renderables: { glyph: input.glyph, fgColor: input.fgColor, name: input.name, renderOrder: RenderOrder.Item },
      items: { effect: input.effect },
    },
  };
}

interface WeaponInput {
  id: string;
  glyph: string;
  fgColor: string;
  name: string;
  slot: EquipmentSlot;
  damageDice: number;
  damageSides: number;
  accuracyBonus: number;
}

export function weapon(input: WeaponInput): EntityTemplate {
  return {
    name: input.id,
    components: {
      renderables: { glyph: input.glyph, fgColor: input.fgColor, name: input.name, renderOrder: RenderOrder.Item },
      equippables: { slot: input.slot, weaponStats: { damageDice: input.damageDice, damageSides: input.damageSides, accuracyBonus: input.accuracyBonus } },
    },
  };
}

interface ArmorInput {
  id: string;
  glyph: string;
  fgColor: string;
  name: string;
  slot: EquipmentSlot;
  acBonus: number;
  evBonus: number;
}

export function armor(input: ArmorInput): EntityTemplate {
  return {
    name: input.id,
    components: {
      renderables: { glyph: input.glyph, fgColor: input.fgColor, name: input.name, renderOrder: RenderOrder.Item },
      equippables: { slot: input.slot, armorStats: { acBonus: input.acBonus, evBonus: input.evBonus } },
    },
  };
}
