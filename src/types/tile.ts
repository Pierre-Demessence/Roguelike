export const TileType = {
  Floor: 1,
  StairsDown: 2,
  Wall: 0,
} as const;
export type TileType = (typeof TileType)[keyof typeof TileType];

export interface Tile {
  blocked: boolean;
  blocksSight: boolean;
  explored: boolean;
  type: TileType;
  visible: boolean;
}
