import type { EntityTemplate } from '@/ecs/template';

import { consumable } from './builders';

export const ITEM_TEMPLATES: EntityTemplate[] = [
  consumable({ id: 'healPotion', name: 'Health Potion', effect: { amount: 8, type: 'heal' }, fgColor: '#a0f', glyph: '!' }),
];
