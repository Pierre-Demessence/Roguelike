import type { EquipRequirements } from '@/components/equipment';
import type { Attributes } from '@/components/fighter';
import type { ItemEffect } from '@/components/item';
import type { EntityTemplate } from '@/ecs/template';

import { EquipmentSlot } from '@/components/equipment';
import { RenderOrder } from '@/components/renderable';
import { BASE_HP, BASE_MP, HP_GROWTH, MP_GROWTH } from '@/config/constants';
import { attributeModifier } from '@/mechanics/dice';

function deriveMaxHp(attributes: Attributes, level: number): number {
  const conMod = attributeModifier(attributes.con);
  return Math.max(1, BASE_HP + level * (HP_GROWTH + Math.max(0, conMod)));
}

function deriveMaxMp(attributes: Attributes, level: number): number {
  const intMod = attributeModifier(attributes.int);
  return Math.max(1, BASE_MP + level * (MP_GROWTH + Math.max(0, intMod)));
}

interface EnemyInput {
  id: string;
  name: string;
  aiType: string;
  attributes: Attributes;
  canAttack?: boolean;
  canMove?: boolean;
  fgColor: string;
  glyph: string;
  level?: number;
}

export function enemy(input: EnemyInput): EntityTemplate {
  const level = input.level ?? 1;
  const maxHp = deriveMaxHp(input.attributes, level);
  return {
    name: input.id,
    tags: ['blockers'],
    components: {
      renderables: { name: input.name, fgColor: input.fgColor, glyph: input.glyph, renderOrder: RenderOrder.Actor },
      ais: {
        type: input.aiType,
        ...(input.canMove === false && { canMove: false }),
        ...(input.canAttack === false && { canAttack: false }),
      },
      fighters: {
        attributes: input.attributes,
        blocksRemaining: 0,
        hp: maxHp,
        level,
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
  fgColor: string;
  glyph: string;
}

export function player(input: PlayerInput): EntityTemplate {
  const level = 1;
  const maxHp = deriveMaxHp(input.attributes, level);
  const maxMp = deriveMaxMp(input.attributes, level);
  return {
    name: 'player',
    tags: ['players', 'blockers'],
    components: {
      inventories: { items: [] },
      renderables: { name: input.name, fgColor: input.fgColor, glyph: input.glyph, renderOrder: RenderOrder.Actor },
      equipments: {
        slots: {
          [EquipmentSlot.Amulet]: null,
          [EquipmentSlot.Body]: null,
          [EquipmentSlot.Cloak]: null,
          [EquipmentSlot.Feet]: null,
          [EquipmentSlot.Hands]: null,
          [EquipmentSlot.Head]: null,
          [EquipmentSlot.MainHand]: null,
          [EquipmentSlot.OffHand]: null,
          [EquipmentSlot.Ring1]: null,
          [EquipmentSlot.Ring2]: null,
        },
      },
      fighters: {
        attributes: input.attributes,
        blocksRemaining: 0,
        hp: maxHp,
        level,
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
  armorPenFlat?: number;
  armorPenPercent?: number;
  baseCritChance?: number;
  blockBypass?: number;
  critMultiplier?: number;
  damageBonus?: number;
  damageDice: number;
  damageSides: number;
  fgColor: string;
  glyph: string;
  requirements?: EquipRequirements;
  slot: EquipmentSlot;
  twoHanded?: boolean;
}

export function weapon(input: WeaponInput): EntityTemplate {
  return {
    name: input.id,
    components: {
      renderables: { name: input.name, fgColor: input.fgColor, glyph: input.glyph, renderOrder: RenderOrder.Item },
      equippables: {
        requirements: input.requirements,
        slot: input.slot,
        weaponStats: {
          accuracyBonus: input.accuracyBonus,
          armorPenFlat: input.armorPenFlat ?? 0,
          armorPenPercent: input.armorPenPercent ?? 0,
          baseCritChance: input.baseCritChance ?? 0,
          blockBypass: input.blockBypass ?? 0,
          critMultiplier: input.critMultiplier ?? 2,
          damageBonus: input.damageBonus ?? 0,
          damageDice: input.damageDice,
          damageSides: input.damageSides,
          twoHanded: input.twoHanded ?? false,
        },
      },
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
  requirements?: EquipRequirements;
  slot: EquipmentSlot;
}

export function armor(input: ArmorInput): EntityTemplate {
  return {
    name: input.id,
    components: {
      equippables: { armorStats: { acBonus: input.acBonus, evBonus: input.evBonus }, requirements: input.requirements, slot: input.slot },
      renderables: { name: input.name, fgColor: input.fgColor, glyph: input.glyph, renderOrder: RenderOrder.Item },
    },
  };
}

interface ShieldInput {
  id: string;
  name: string;
  acBonus?: number;
  blockChance: number;
  blockValue: number;
  evBonus?: number;
  fgColor: string;
  glyph: string;
  maxBlocksPerTurn: number;
}

export function shield(input: ShieldInput): EntityTemplate {
  return {
    name: input.id,
    components: {
      renderables: { name: input.name, fgColor: input.fgColor, glyph: input.glyph, renderOrder: RenderOrder.Item },
      equippables: {
        slot: EquipmentSlot.OffHand,
        shieldStats: {
          acBonus: input.acBonus ?? 0,
          blockChance: input.blockChance,
          blockValue: input.blockValue,
          evBonus: input.evBonus ?? 0,
          maxBlocksPerTurn: input.maxBlocksPerTurn,
        },
      },
    },
  };
}
