import type { EntityTemplate } from '@/ecs/template';

import { player } from './builders';

export const PLAYER_TEMPLATE: EntityTemplate = player({
  name: 'Player',
  classId: 'warrior',
  raceId: 'human',
});
