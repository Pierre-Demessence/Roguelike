import type { EntityTemplate } from '@/ecs/template';

let enemyTemplates: EntityTemplate[] = [];
let itemTemplates: EntityTemplate[] = [];
let playerTemplate: EntityTemplate | null = null;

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
};
