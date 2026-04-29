import type { Theme } from '../theme';
import type { TileId } from '@/types/tile';

export const volcanic: Theme = {
  id: 'volcanic',
  ambient: { fogTint: '#3a1410', lightLevel: 0.85 },
  displayName: 'Volcanic Caves',
  loot: { entries: [] },
  monsters: { entries: [] },
  pipeline: [
    { params: { fillProbability: 0.48, iterations: 4 }, step: 'cellular_automata' },
    { params: { sizeRatio: 0.08, surface: 'lava' }, step: 'lake' },
    { params: { sizeRatio: 0.04, surface: 'chasm' }, step: 'lake' },
    { params: {}, step: 'place_stairs' },
  ],
  tileFor: {
    Decoration: { default: 'flagstone_floor' as TileId },
    Door: { default: 'oak_door_closed' as TileId },
    Floor: 'flagstone_floor' as TileId,
    StairsDown: 'stairs_down' as TileId,
    StairsUp: { default: 'flagstone_floor' as TileId },
    Vault: { default: 'flagstone_floor' as TileId },
    Wall: 'rough_basalt_wall' as TileId,
    Surface: {
      chasm: 'chasm' as TileId,
      default: 'flagstone_floor' as TileId,
      lava: 'lava' as TileId,
    },
  },
  validation: {
    blockedBy: ['lava' as TileId, 'chasm' as TileId],
    maxWalkableRatio: 0.65,
    minWalkableRatio: 0.25,
    requireConnected: false,
    stairsReachable: 'unlessBlockedBy',
  },
};
