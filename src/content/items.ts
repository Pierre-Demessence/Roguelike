import type { EntityTemplate } from '@pierre/ecs/template';

import { consumable, junkItem } from './builders';

export const ITEM_TEMPLATES: EntityTemplate[] = [
  consumable({ id: 'healPotion', name: 'Health Potion', effect: { amount: 8, type: 'heal' }, fgColor: '#a0f', glyph: '!' }),
  junkItem({ id: 'oldBone', name: 'Old Bone', description: 'A dusty bone. Useless, but you picked it up anyway.', fgColor: '#b89', glyph: '%' }),
];
