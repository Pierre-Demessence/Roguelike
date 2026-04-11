import type { EntityTemplate } from '@/ecs/template';

import { player } from './builders';

export const PLAYER_TEMPLATE: EntityTemplate = player({
  name: 'Player',
  attributes: { dex: 12, int: 10, str: 12 },
  baseEv: 10,
  baseHp: 20,
  baseMp: 10,
  damageDice: 1,
  damageSides: 4,
  fgColor: '#fff',
  glyph: '@',
});
