import type { EquipRequirements } from '@/components/equipment';
import type { Attributes } from '@/components/fighter';
import type { ItemEffect } from '@/components/item';
import type { EntityTemplate } from '@/ecs/template';

import { EquipmentSlot } from '@/components/equipment';
import { RenderOrder } from '@/components/renderable';
import { getRace } from '@/content/registry';
import { attributeModifier } from '@/mechanics/dice';
import { isClassAllowed } from '@/types/race';

export function deriveMaxHp(raceId: string, attributes: Attributes, level: number): number {
  const race = getRace(raceId);
  const conMod = attributeModifier(attributes.con);
  return Math.max(1, race.baseHp + level * (race.hpGrowth + Math.max(0, conMod)));
}

export function deriveMaxMp(raceId: string, attributes: Attributes, level: number): number {
  const race = getRace(raceId);
  const intMod = attributeModifier(attributes.int);
  return Math.max(0, race.baseMp + level * (race.mpGrowth + Math.max(0, intMod)));
}

interface CreatureInput {
  id: string;
  name: string;
  aiType?: string;
  attributeOverrides?: Partial<Attributes>;
  canAttack?: boolean;
  canMove?: boolean;
  classId?: string;
  fgColor?: string;
  glyph?: string;
  level?: number;
  raceId: string;
  tags?: string[];
}

export function creature(input: CreatureInput): EntityTemplate {
  const race = getRace(input.raceId);
  if (!isClassAllowed(race, input.classId)) {
    if (input.classId) {
      throw new Error(`Class '${input.classId}' is not allowed for race '${input.raceId}'`);
    }
    throw new Error(`Race '${input.raceId}' requires a class`);
  }
  const level = input.level ?? 1;
  const attributes = { ...race.baseStats, ...input.attributeOverrides };
  const maxHp = deriveMaxHp(input.raceId, attributes, level);
  const maxMp = deriveMaxMp(input.raceId, attributes, level);

  const components: Record<string, unknown> = {
    fighters: {
      attributes,
      blocksRemaining: 0,
      classId: input.classId,
      hp: maxHp,
      level,
      maxHp,
      maxMp,
      mp: maxMp,
      raceId: input.raceId,
    },
    renderables: {
      name: input.name,
      fgColor: input.fgColor ?? race.fgColor,
      glyph: input.glyph ?? race.glyph,
      renderOrder: RenderOrder.Actor,
    },
  };

  if (input.aiType) {
    components.ais = {
      type: input.aiType,
      ...(input.canMove === false && { canMove: false }),
      ...(input.canAttack === false && { canAttack: false }),
    };
  }

  return {
    name: input.id,
    components,
    tags: input.tags ?? ['blockers'],
  };
}

interface PlayerInput {
  name: string;
  classId?: string;
  fgColor?: string;
  glyph?: string;
  raceId: string;
}

export function player(input: PlayerInput): EntityTemplate {
  const race = getRace(input.raceId);
  if (!isClassAllowed(race, input.classId)) {
    if (input.classId) {
      throw new Error(`Class '${input.classId}' is not allowed for race '${input.raceId}'`);
    }
    throw new Error(`Race '${input.raceId}' requires a class`);
  }
  const level = 1;
  const attributes = { ...race.baseStats };
  const maxHp = deriveMaxHp(input.raceId, attributes, level);
  const maxMp = deriveMaxMp(input.raceId, attributes, level);
  return {
    name: 'player',
    tags: ['players', 'blockers'],
    components: {
      inventories: { items: [] },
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
        attributes,
        blocksRemaining: 0,
        classId: input.classId,
        hp: maxHp,
        level,
        maxHp,
        maxMp,
        mp: maxMp,
        raceId: input.raceId,
      },
      renderables: {
        name: input.name,
        fgColor: input.fgColor ?? race.fgColor,
        glyph: input.glyph ?? race.glyph,
        renderOrder: RenderOrder.Actor,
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
