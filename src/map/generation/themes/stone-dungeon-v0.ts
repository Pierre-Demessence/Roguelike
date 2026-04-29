import type { Theme } from '../theme';
import type { TileId } from '@/types/tile';

export const stoneDungeonV0: Theme = {
  id: 'stone-dungeon-v0',
  rules: [
    {
      role: 'Wall',
      rules: [{ tileId: 'basalt_wall' as TileId, matches: () => true }],
    },
    {
      role: 'Floor',
      rules: [{ tileId: 'flagstone_floor' as TileId, matches: () => true }],
    },
    {
      role: 'StairsDown',
      rules: [{ tileId: 'stairs_down' as TileId, matches: () => true }],
    },
  ],
};
