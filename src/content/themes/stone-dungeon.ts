import type { Theme } from '@/map/generation/theme';
import type { TileId } from '@/types/tile';

export const stoneDungeon: Theme = {
  id: 'stone-dungeon',
  displayName: 'Stone Dungeon',
  mapSize: { height: 60, width: 80 },
  validation: { requireConnected: true, stairsReachable: 'always' },
  loot: {
    density: { base: 0.04 },
    entries: [
      { source: { kind: 'material' }, weight: 2 },
      { source: { id: 'healPotion', kind: 'template' }, weight: 3 },
    ],
  },
  monsters: {
    entries: [
      // Race-centric: each entry expands into one classless template
      // (when the race allows it) plus one per compatible class. Use
      // `spawnWeightMul` for theme-specific bias; depth/theme gating
      // flows from the race registry.
      { raceId: 'orc' },
      { raceId: 'troll' },
      { raceId: 'goblin' },
      { raceId: 'gnome' },
      { raceId: 'skeleton' },
    ],
  },
  pipeline: [
    { params: { maxRooms: 12, minRooms: 6, roomMaxSize: 10, roomMinSize: 4 }, step: 'rooms_corridors' },
    { params: {}, step: 'place_stairs' },
    { params: { ringThickness: 1 }, step: 'trim_to_floor' },
  ],
  tileFor: {
    Decoration: { default: 'flagstone_floor' as TileId },
    Door: { default: 'oak_door_closed' as TileId },
    Floor: 'flagstone_floor' as TileId,
    StairsDown: 'stairs_down' as TileId,
    StairsUp: { default: 'flagstone_floor' as TileId },
    Surface: { default: 'flagstone_floor' as TileId },
    Vault: { default: 'flagstone_floor' as TileId },
    Void: 'void' as TileId,
    Wall: 'basalt_wall' as TileId,
  },
};
