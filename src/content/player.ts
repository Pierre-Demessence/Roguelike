import type { EntityTemplate } from '@pierre/ecs/template';

import { player } from './builders';

export const PLAYER_TEMPLATE: EntityTemplate = player({
  name: 'Player',
  classId: 'warrior',
  raceId: 'human',
});
