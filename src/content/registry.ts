import type { EntityTemplate } from '@/ecs/template';
import type { GameClass } from '@/types/class';
import type { Race } from '@/types/race';

let enemyTemplates: EntityTemplate[] = [];
let itemTemplates: EntityTemplate[] = [];
let playerTemplate: EntityTemplate | null = null;

let raceMap = new Map<string, Race>();
let raceList: Race[] = [];
let classMap = new Map<string, GameClass>();
let classList: GameClass[] = [];

export const content = {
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

  registerClasses(classes: GameClass[]) {
    classList = classes;
    classMap = new Map(classes.map(c => [c.id, c]));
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
