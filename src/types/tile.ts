import type { TileId } from './tile-registry';

export type { TileId };
export type { TileDef, TileEffect } from './tile-registry';

export {
  allTileDefs,
  blocksSight,
  defineTile,
  getMovementCost,
  getTileDef,
  isPassable,
  tryGetTileDef,
} from './tile-registry';

export interface Tile {
  explored: boolean;
  tileId: TileId;
  visible: boolean;
  visualSeed: number;
}
