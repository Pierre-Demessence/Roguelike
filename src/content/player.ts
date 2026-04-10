import type { EntityTemplate } from '@/ecs/template';
import { player } from './builders';

export const PLAYER_TEMPLATE: EntityTemplate = player({
  glyph: '@', fgColor: '#fff', name: 'Player',
  attributes: { str: 12, dex: 12, int: 10 },
  baseHp: 20, baseMp: 10, baseEv: 10,
  damageDice: 1, damageSides: 4,
});
