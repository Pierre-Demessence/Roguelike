import type { Theme } from '@/map/generation/theme';
import type { TileId } from '@/types/tile';

export const volcanic: Theme = {
  id: 'volcanic',
  ambient: { fogTint: '#3a1410', lightLevel: 0.85 },
  displayName: 'Volcanic Caves',
  mapSize: { height: 60, width: 80 },
  loot: {
    density: { base: 0.04 },
    entries: [
      { source: { kind: 'material' }, weight: 2 },
      { source: { id: 'healPotion', kind: 'template' }, weight: 3 },
    ],
  },
  monsters: {
    // TODO: fire-themed race not yet implemented — using generic pool.
    // See tracking issue: VOLCANIC fire-themed race.
    entries: [
      { raceId: 'orc' },
      { raceId: 'troll' },
      { raceId: 'goblin' },
      { raceId: 'gnome' },
      { raceId: 'skeleton' },
    ],
  },
  pipeline: [
    { params: { fillProbability: 0.48, iterations: 4 }, step: 'cellular_automata' },
    { params: { sizeRatio: 0.08, surface: 'lava' }, step: 'lake' },
    { params: { sizeRatio: 0.04, surface: 'chasm' }, step: 'lake' },
    { params: {}, step: 'place_stairs' },
    { params: { ringThickness: 1 }, step: 'trim_to_floor' },
  ],
  tileFor: {
    Decoration: { default: 'flagstone_floor' as TileId },
    Door: { default: 'oak_door_closed' as TileId },
    Floor: 'flagstone_floor' as TileId,
    StairsDown: 'stairs_down' as TileId,
    StairsUp: { default: 'flagstone_floor' as TileId },
    Vault: { default: 'flagstone_floor' as TileId },
    Void: 'void' as TileId,
    Wall: 'rough_basalt_wall' as TileId,
    Surface: {
      chasm: 'chasm' as TileId,
      default: 'flagstone_floor' as TileId,
      lava: 'lava' as TileId,
    },
  },
  validation: {
    blockedBy: ['lava' as TileId, 'chasm' as TileId],
    maxWalkableRatio: 0.95,
    minBboxHeight: 20,
    minBboxWidth: 30,
    minWalkableRatio: 0.20,
    requireConnected: false,
    stairsReachable: 'unlessBlockedBy',
  },
};
