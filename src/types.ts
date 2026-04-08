export type EntityId = number;

export interface Position {
  x: number;
  y: number;
}

export const RenderOrder = {
  Corpse: 0,
  Item: 1,
  Actor: 2,
} as const;
export type RenderOrder = (typeof RenderOrder)[keyof typeof RenderOrder];

export interface Renderable {
  glyph: string;
  fgColor: string;
  bgColor?: string;
  name: string;
  renderOrder: RenderOrder;
}

export interface Fighter {
  maxHp: number;
  hp: number;
  attack: number;
  defense: number;
}

export interface AI {
  type: 'basic' | 'confused';
  turnsRemaining?: number;
  lastKnownPlayerPos?: Position;
}

export type ItemEffect = { type: 'heal'; amount: number };

export interface ItemComponent {
  effect: ItemEffect;
}

export interface Entity {
  id: EntityId;
  position: Position;
  renderable: Renderable;
  fighter?: Fighter;
  ai?: AI;
  item?: ItemComponent;
  isPlayer?: boolean;
  blocksMovement?: boolean;
  stairs?: boolean;
  isDead?: boolean;
}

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

export type ActionType =
  | { type: 'move'; dx: number; dy: number }
  | { type: 'wait' }
  | { type: 'pickup' }
  | { type: 'useItem'; itemIndex: number }
  | { type: 'descend' }
  | { type: 'toggleRenderer' };

export type RenderMode = 'ascii' | 'tiles';
