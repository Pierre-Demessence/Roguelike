import type { EntityTemplate } from '@pierre/ecs/template';

import { creature } from './builders';

export const ENEMY_TEMPLATES: EntityTemplate[] = [
  creature({
    id: 'targetDummy',
    name: 'Target Dummy',
    aiType: 'basic',
    attributeOverrides: { agi: 1, con: 20, dex: 1, int: 1, lck: 1, per: 1, str: 1, wil: 1 },
    canAttack: false,
    canMove: false,
    fgColor: '#a86',
    glyph: 'd',
    raceId: 'construct',
  }),

  creature({
    id: 'combatDummy',
    name: 'Combat Dummy',
    aiType: 'basic',
    attributeOverrides: { agi: 8, con: 18, dex: 10, int: 1, lck: 5, per: 10, str: 12, wil: 1 },
    canAttack: true,
    canMove: false,
    fgColor: '#c64',
    glyph: 'D',
    raceId: 'construct',
  }),
];
