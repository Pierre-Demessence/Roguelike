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

  enemy({
    id: 'targetDummy',
    name: 'Target Dummy',
    aiType: 'basic',
    attributes: { agi: 1, con: 20, dex: 1, int: 1, lck: 1, per: 1, str: 1, wil: 1 },
    canAttack: false,
    canMove: false,
    fgColor: '#a86',
    glyph: 'd',
  }),

  enemy({
    id: 'combatDummy',
    name: 'Combat Dummy',
    aiType: 'basic',
    attributes: { agi: 8, con: 18, dex: 10, int: 1, lck: 5, per: 10, str: 12, wil: 1 },
    canAttack: true,
    canMove: false,
    fgColor: '#c64',
    glyph: 'D',
  }),
];

content.registerEnemies(ENEMY_TEMPLATES);
if (import.meta.hot) {
  import.meta.hot.accept();
}
