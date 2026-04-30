import type { Theme } from '@/map/generation/theme';
import type { TileId } from '@/types/tile';

export const stoneDungeon: Theme = {
  id: 'stone-dungeon',
  displayName: 'Stone Dungeon',
  loot: { density: { itemsPerRoom: 2 }, entries: [] },
  mapSize: { height: 60, width: 80 },
  monsters: { entries: [] },
  validation: { requireConnected: true, stairsReachable: 'always' },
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
