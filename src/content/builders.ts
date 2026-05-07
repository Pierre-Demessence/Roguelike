import type { EntityTemplate } from '@pierre/ecs/template';

import type { Equippable, EquipRequirements } from '@/components/equipment';
import type { Attributes } from '@/components/fighter';
import type { ItemEffect } from '@/components/item-effect';
import type { ItemInfo } from '@/components/item-info';
import type { Renderable } from '@/components/renderable';
import type { MaterialItemModifiers } from '@/mechanics/item-modifiers';
import type { BaseType, Material } from '@/types/material';

import { composeTemplates } from '@pierre/ecs/template';

import { EquipmentSlot } from '@/components/equipment';
import { RenderOrder } from '@/components/renderable';
import { getBaseType, getEnchantment, getGameClass, getMaterial, getRace } from '@/content/registry';
import { attributeModifier } from '@/mechanics/dice';
import { applyEnchantment, applyEnhancement, assertEnchantmentAllowed, modifiedItemName, normalizeEnhancement } from '@/mechanics/item-modifiers';
import { computeDisplayName, effectiveItemTags, isMaterialCompatible } from '@/types/material';
import { canRaceHaveEquipment, canRaceHaveInventory, isClassAllowed } from '@/types/race';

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
  gold?: number;
  hasEquipment?: boolean;
  hasInventory?: boolean;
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
  const gameClass = input.classId ? getGameClass(input.classId) : undefined;
  const level = input.level ?? 1;
  const attributes = { ...race.baseStats, ...input.attributeOverrides };
  const maxHp = deriveMaxHp(input.raceId, attributes, level);
  const maxMp = deriveMaxMp(input.raceId, attributes, level);
  const hasEquipment = input.hasEquipment === true && canRaceHaveEquipment(race);
  const hasInventory = canRaceHaveInventory(race) && (input.hasInventory === true || hasEquipment);
  const tintId = input.classId ?? input.raceId;

  const components: Record<string, unknown> = {
    fighters: {
      attributes,
      blocksRemaining: 0,
      classId: input.classId,
      gold: input.gold ?? 0,
      hp: maxHp,
      hpRegenAccum: 0,
      level,
      maxHp,
      maxMp,
      mp: maxMp,
      mpRegenAccum: 0,
      raceId: input.raceId,
      statGrowthCarry: {},
      xp: 0,
    },
    renderables: {
      name: input.name,
      fgColor: input.fgColor ?? gameClass?.fgColor ?? race.fgColor,
      glyph: input.glyph ?? race.glyph,
      materialId: tintId,
      renderOrder: RenderOrder.Actor,
      spriteKey: input.raceId,
    },
  };

  if (input.aiType) {
    components.ais = {
      type: input.aiType,
      ...(input.canMove === false && { canMove: false }),
      ...(input.canAttack === false && { canAttack: false }),
    };
  }

  if (hasInventory) {
    components.inventories = { items: [] };
  }

  if (hasEquipment) {
    components.inventories ??= { items: [] };
    components.equipments = {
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
  const base = creature({
    id: 'player',
    name: input.name,
    classId: input.classId,
    fgColor: input.fgColor,
    glyph: input.glyph,
    hasEquipment: true,
    hasInventory: true,
    raceId: input.raceId,
    tags: [],
  });
  return composeTemplates(base, {
    name: 'player',
    tags: ['players', 'blockers', 'playerControlled', 'activeTurn', 'cameraTarget'],
  });
}

interface ConsumableInput {
  id: string;
  name: string;
  effect: ItemEffect;
  fgColor: string;
  glyph: string;
  weight?: number;
}

export function consumable(input: ConsumableInput): EntityTemplate {
  return {
    name: input.id,
    components: {
      itemEffects: { effect: input.effect },
      itemInfos: { category: 'consumable', weight: input.weight ?? 1 },
      renderables: { name: input.name, fgColor: input.fgColor, glyph: input.glyph, renderOrder: RenderOrder.Item, spriteKey: input.id },
    },
  };
}

interface JunkInput {
  id: string;
  name: string;
  description?: string;
  fgColor: string;
  glyph: string;
  weight?: number;
}

export function junkItem(input: JunkInput): EntityTemplate {
  return {
    name: input.id,
    components: {
      itemInfos: { category: 'junk' as const, description: input.description, weight: input.weight ?? 1 },
      renderables: { name: input.name, fgColor: input.fgColor, glyph: input.glyph, renderOrder: RenderOrder.Item, spriteKey: input.id },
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
  weight?: number;
}

export function weapon(input: WeaponInput): EntityTemplate {
  return {
    name: input.id,
    components: {
      itemInfos: { category: 'equipment', weight: input.weight ?? 4 },
      renderables: { name: input.name, fgColor: input.fgColor, glyph: input.glyph, renderOrder: RenderOrder.Item, spriteKey: input.id },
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
  weight?: number;
}

export function armor(input: ArmorInput): EntityTemplate {
  return {
    name: input.id,
    components: {
      equippables: { armorStats: { acBonus: input.acBonus, evBonus: input.evBonus }, requirements: input.requirements, slot: input.slot },
      itemInfos: { category: 'equipment', weight: input.weight ?? 4 },
      renderables: { name: input.name, fgColor: input.fgColor, glyph: input.glyph, renderOrder: RenderOrder.Item, spriteKey: input.id },
    },
  };
}

interface ShieldInput {
  id: string;
  name: string;
  blockChance: number;
  blockValue: number;
  fgColor: string;
  glyph: string;
  maxBlocksPerTurn: number;
  weight?: number;
}

export function shield(input: ShieldInput): EntityTemplate {
  return {
    name: input.id,
    components: {
      itemInfos: { category: 'equipment', weight: input.weight ?? 4 },
      renderables: { name: input.name, fgColor: input.fgColor, glyph: input.glyph, renderOrder: RenderOrder.Item, spriteKey: input.id },
      equippables: {
        slot: EquipmentSlot.OffHand,
        shieldStats: {
          blockChance: input.blockChance,
          blockValue: input.blockValue,
          maxBlocksPerTurn: input.maxBlocksPerTurn,
        },
      },
    },
  };
}

export function materialItemWeight(bt: BaseType, mat: Material): number {
  if (bt.weight === 0)
    return 0;
  return Math.max(1, Math.round(bt.weight * mat.weightMod));
}

function materialRenderable(bt: BaseType, mat: Material, displayName: string): Renderable {
  return {
    name: displayName,
    fgColor: mat.fgColor,
    glyph: bt.glyph,
    materialId: mat.id,
    renderOrder: RenderOrder.Item,
    spriteKey: bt.id,
    spriteTags: [...effectiveItemTags(bt, mat)],
  };
}

function buildWeaponTemplate(bt: BaseType, mat: Material, displayName: string): EntityTemplate {
  return {
    name: `${mat.id}-${bt.id}`,
    components: {
      itemInfos: { category: 'equipment', weight: materialItemWeight(bt, mat) },
      renderables: materialRenderable(bt, mat, displayName),
      equippables: {
        slot: bt.slot,
        weaponStats: {
          accuracyBonus: bt.accuracyBonus ?? 0,
          accuracyFalloffPerTile: bt.accuracyFalloffPerTile,
          armorPenFlat: bt.armorPenFlat ?? 0,
          armorPenPercent: 0,
          baseCritChance: bt.baseCritChance ?? 0,
          blockBypass: bt.blockBypass ?? 0,
          critMultiplier: bt.critMultiplier ?? 2,
          damageBonus: mat.damageMod ?? 0,
          damageDice: bt.damageDice ?? 1,
          damageSides: bt.damageSides ?? 4,
          range: bt.range,
          twoHanded: bt.twoHanded ?? false,
        },
      },
    },
  };
}

function buildShieldTemplate(bt: BaseType, mat: Material, displayName: string): EntityTemplate {
  return {
    name: `${mat.id}-${bt.id}`,
    components: {
      itemInfos: { category: 'equipment', weight: materialItemWeight(bt, mat) },
      renderables: materialRenderable(bt, mat, displayName),
      equippables: {
        slot: bt.slot,
        shieldStats: {
          blockChance: bt.blockChance ?? 0,
          blockValue: (bt.blockValue ?? 0) + (mat.blockValueMod ?? 0),
          maxBlocksPerTurn: bt.maxBlocksPerTurn ?? 1,
        },
      },
    },
  };
}

function buildArmorTemplate(bt: BaseType, mat: Material, displayName: string): EntityTemplate {
  return {
    name: `${mat.id}-${bt.id}`,
    components: {
      itemInfos: { category: 'equipment', weight: materialItemWeight(bt, mat) },
      renderables: materialRenderable(bt, mat, displayName),
      equippables: {
        slot: bt.slot,
        armorStats: {
          acBonus: (bt.acBonus ?? 0) + (mat.acMod ?? 0),
          evBonus: (bt.evBonus ?? 0) + (mat.evMod ?? 0),
        },
      },
    },
  };
}

function buildAccessoryTemplate(bt: BaseType, mat: Material, displayName: string): EntityTemplate {
  return {
    name: `${mat.id}-${bt.id}`,
    components: {
      itemInfos: { category: 'equipment', weight: materialItemWeight(bt, mat) },
      renderables: materialRenderable(bt, mat, displayName),
      equippables: {
        slot: bt.slot,
        armorStats: {
          acBonus: (bt.acBonus ?? 0) + (mat.acMod ?? 0),
          evBonus: (bt.evBonus ?? 0) + (mat.evMod ?? 0),
        },
      },
    },
  };
}

function applyMaterialItemModifiers(template: EntityTemplate, bt: BaseType, mat: Material, baseDisplayName: string, modifiers: MaterialItemModifiers | undefined): EntityTemplate {
  const enhancement = normalizeEnhancement(modifiers?.enhancement);
  const enchantments = (modifiers?.enchantmentIds ?? []).map(id => getEnchantment(id));
  for (const enchantment of enchantments) {
    assertEnchantmentAllowed(enchantment, bt);
  }

  const components = template.components!;
  const equippable = components.equippables as Equippable;
  const itemInfo = components.itemInfos as ItemInfo;

  if (enhancement !== undefined)
    applyEnhancement(equippable, bt, mat, enhancement);
  for (const enchantment of enchantments) {
    applyEnchantment(equippable, itemInfo, enchantment);
  }
  if (enchantments.length > 0)
    equippable.enchantmentIds = enchantments.map(enchantment => enchantment.id);

  const renderable = components.renderables as Renderable;
  renderable.name = modifiedItemName(baseDisplayName, enhancement, enchantments);
  return template;
}

export function materialItem(baseTypeId: string, materialId: string, modifiers?: MaterialItemModifiers): EntityTemplate {
  const bt = getBaseType(baseTypeId);
  const mat = getMaterial(materialId);
  if (!isMaterialCompatible(bt, mat)) {
    throw new Error(`Material '${materialId}' is not compatible with base type '${baseTypeId}'`);
  }
  const displayName = computeDisplayName(bt, mat);

  const template = (() => {
    switch (bt.category) {
      case 'weapon': return buildWeaponTemplate(bt, mat, displayName);
      case 'shield': return buildShieldTemplate(bt, mat, displayName);
      case 'armor': return buildArmorTemplate(bt, mat, displayName);
      case 'accessory': return buildAccessoryTemplate(bt, mat, displayName);
    }
  })();
  return applyMaterialItemModifiers(template, bt, mat, displayName, modifiers);
}
