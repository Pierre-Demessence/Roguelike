import type { EntityTemplate } from '@/ecs/template';

import { player } from './builders';
import { content } from './registry';

export const PLAYER_TEMPLATE: EntityTemplate = player({
  name: 'Player',
  attributes: { agi: 10, con: 10, dex: 11, int: 10, lck: 10, per: 10, str: 11, wil: 10 },
  fgColor: '#fff',
  glyph: '@',
});

content.registerPlayer(PLAYER_TEMPLATE);
if (import.meta.hot) {
  import.meta.hot.accept();
}
