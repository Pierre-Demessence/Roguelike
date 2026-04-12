import type { EntityTemplate } from '@/ecs/template';

import { enemy } from './builders';
import { content } from './registry';

export const ENEMY_TEMPLATES: EntityTemplate[] = [
  enemy({
    id: 'orc',
    name: 'Orc',
    aiType: 'basic',
    attributes: { agi: 9, con: 12, dex: 10, int: 6, lck: 8, per: 10, str: 14, wil: 7 },
    fgColor: '#3f3',
    glyph: 'o',
  }),

  enemy({
    id: 'troll',
    name: 'Troll',
    aiType: 'basic',
    attributes: { agi: 7, con: 16, dex: 8, int: 4, lck: 6, per: 8, str: 16, wil: 6 },
    fgColor: '#0a0',
    glyph: 'T',
  }),
];

content.registerEnemies(ENEMY_TEMPLATES);
if (import.meta.hot) {
  import.meta.hot.accept();
}
