import type { EntityTemplate } from '@/ecs/template';

import { enemy } from './builders';
import { content } from './registry';

export const ENEMY_TEMPLATES: EntityTemplate[] = [
  enemy({ id: 'orc', name: 'Orc', aiType: 'basic', attributes: { dex: 10, int: 6, str: 12 }, baseAc: 1, baseEv: 10, baseHp: 8, damageDice: 1, damageSides: 6, fgColor: '#3f3', glyph: 'o' }),

  enemy({ id: 'troll', name: 'Troll', aiType: 'basic', attributes: { dex: 8, int: 4, str: 16 }, baseAc: 2, baseEv: 10, baseHp: 10, damageDice: 2, damageSides: 4, fgColor: '#0a0', glyph: 'T' }),
];

content.registerEnemies(ENEMY_TEMPLATES);
if (import.meta.hot) {
  import.meta.hot.accept();
}
