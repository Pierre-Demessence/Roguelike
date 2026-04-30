import type { FloorSchedule } from '@/map/generation/floor-schedule';

import { defineFloorSchedule } from '@/map/generation/floor-schedule';

/**
 * Default schedule used by `generateDungeon`. Placeholder mix of the two
 * production themes registered today; expand when more themes ship.
 */
export const DEFAULT_FLOOR_SCHEDULE: FloorSchedule = defineFloorSchedule([
  { range: [1, 4], themeId: 'stone-dungeon' },
  { range: [5, 99], themeId: 'volcanic' },
]);
