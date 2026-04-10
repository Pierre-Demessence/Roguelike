import type { EntityTemplate } from '@/ecs/template';
import { enemy } from './builders';

export const ENEMY_TEMPLATES: EntityTemplate[] = [
  enemy({ id: 'orc', glyph: 'o', fgColor: '#3f3', name: 'Orc',
    attributes: { str: 12, dex: 10, int: 6 },
    baseHp: 8, baseAc: 1, baseEv: 10,
    damageDice: 1, damageSides: 6, aiType: 'basic' }),

  enemy({ id: 'troll', glyph: 'T', fgColor: '#0a0', name: 'Troll',
    attributes: { str: 16, dex: 8, int: 4 },
    baseHp: 10, baseAc: 2, baseEv: 10,
    damageDice: 2, damageSides: 4, aiType: 'basic' }),
];
