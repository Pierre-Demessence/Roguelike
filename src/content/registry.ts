import type { EntityTemplate } from '@pierre/ecs/template';

import type { GameClass } from '@/types/class';
import type { Enchantment } from '@/types/enchantment';
import type { BaseType, Material } from '@/types/material';
import type { Race } from '@/types/race';

let enemyTemplates: EntityTemplate[] = [];
let itemTemplates: EntityTemplate[] = [];
let playerTemplate: EntityTemplate | null = null;

let raceMap = new Map<string, Race>();
let raceList: Race[] = [];
let classMap = new Map<string, GameClass>();
let classList: GameClass[] = [];
let baseTypeMap = new Map<string, BaseType>();
let baseTypeList: BaseType[] = [];
let materialMap = new Map<string, Material>();
let materialList: Material[] = [];
let enchantmentMap = new Map<string, Enchantment>();
let enchantmentList: Enchantment[] = [];

export const content = {
  get consumables() { return itemTemplates.filter(t => t.components?.itemEffects); },
  get enemies() { return enemyTemplates; },
  get equipment() { return itemTemplates.filter(t => t.components?.equippables); },
  get items() { return itemTemplates; },

  registerEnemies(templates: EntityTemplate[]) { enemyTemplates = templates; },
  registerItems(templates: EntityTemplate[]) { itemTemplates = templates; },
  registerPlayer(template: EntityTemplate) { playerTemplate = template; },

  get player() {
    if (!playerTemplate) {
      throw new Error('Player template not registered. Ensure content modules are imported.');
    }
    return playerTemplate;
  },

  registerBaseTypes(types: BaseType[]) {
    baseTypeList = types;
    baseTypeMap = new Map(types.map(t => [t.id, t]));
  },

  registerClasses(classes: GameClass[]) {
    classList = classes;
    classMap = new Map(classes.map(c => [c.id, c]));
  },

  registerEnchantments(enchantments: Enchantment[]) {
    enchantmentList = enchantments;
    enchantmentMap = new Map(enchantments.map(enchantment => [enchantment.id, enchantment]));
  },

  registerMaterials(mats: Material[]) {
    materialList = mats;
    materialMap = new Map(mats.map(m => [m.id, m]));
  },

  registerRaces(races: Race[]) {
    raceList = races;
    raceMap = new Map(races.map(r => [r.id, r]));
  },
};

export function getRace(id: string): Race {
  const race = raceMap.get(id);
  if (!race)
    throw new Error(`Unknown race: ${id}`);
  return race;
}

export function getAllRaces(): readonly Race[] {
  return raceList;
}

export function getGameClass(id: string): GameClass {
  const cls = classMap.get(id);
  if (!cls)
    throw new Error(`Unknown class: ${id}`);
  return cls;
}

export function getAllClassIds(): string[] {
  return classList.map(c => c.id);
}

export function getAllClasses(): readonly GameClass[] {
  return classList;
}

/**
 * Look up an item template by its content id (e.g. `'healPotion'`).
 * Builders set `EntityTemplate.name` to the input `id`, so this is just
 * a typed find — but the convention is non-obvious enough to warrant
 * its own accessor and centralized error message.
 */
export function getItemTemplate(id: string): EntityTemplate | null {
  return itemTemplates.find(t => t.name === id) ?? null;
}

export function getEnchantment(id: string): Enchantment {
  const enchantment = enchantmentMap.get(id);
  if (!enchantment)
    throw new Error(`Unknown enchantment: ${id}`);
  return enchantment;
}

export function getAllEnchantments(): readonly Enchantment[] {
  return enchantmentList;
}

export function getBaseType(id: string): BaseType {
  const bt = baseTypeMap.get(id);
  if (!bt)
    throw new Error(`Unknown base type: ${id}`);
  return bt;
}

export function getAllBaseTypes(): readonly BaseType[] {
  return baseTypeList;
}

export function getMaterial(id: string): Material {
  const mat = materialMap.get(id);
  if (!mat)
    throw new Error(`Unknown material: ${id}`);
  return mat;
}

export function getAllMaterials(): readonly Material[] {
  return materialList;
}
