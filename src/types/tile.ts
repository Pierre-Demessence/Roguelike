export const TileType = {
  Wall: 0,
  Floor: 1,
  StairsDown: 2,
} as const;
export type TileType = (typeof TileType)[keyof typeof TileType];

export interface Tile {
  type: TileType;
  blocked: boolean;
  blocksSight: boolean;
  explored: boolean;
  visible: boolean;
}
