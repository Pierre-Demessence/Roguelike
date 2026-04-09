import type { EnemyTemplate } from '../types';

export const ENEMY_TEMPLATES: EnemyTemplate[] = [
  // Orc: STR 12 (+1), DEX 10 (+0), INT 6 (-2) → HP = 8 + 1*4 = 12
  { id: 'orc', glyph: 'o', fgColor: '#3f3', name: 'Orc',
    attributes: { str: 12, dex: 10, int: 6 },
    baseHp: 8, hpPerStr: 4, baseAc: 1, baseEv: 10,
    damageDice: 1, damageSides: 6, aiType: 'basic' },

  // Troll: STR 16 (+3), DEX 8 (-1), INT 4 (-3) → HP = 10 + 3*4 = 22
  { id: 'troll', glyph: 'T', fgColor: '#0a0', name: 'Troll',
    attributes: { str: 16, dex: 8, int: 4 },
    baseHp: 10, hpPerStr: 4, baseAc: 2, baseEv: 10,
    damageDice: 2, damageSides: 4, aiType: 'basic' },
];
