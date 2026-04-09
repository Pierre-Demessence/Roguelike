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

export interface Attributes {
  str: number;
  dex: number;
  int: number;
}

export interface Fighter {
  maxHp: number;
  hp: number;
  maxMp: number;
  mp: number;
  baseAc: number;
  baseEv: number;
  attributes?: Attributes;
  damageDice?: number;
  damageSides?: number;
  damageBonus?: number;
  accuracyBonus?: number;
}

export interface AI {
  type: 'basic' | 'confused';
  turnsRemaining?: number;
  lastKnownPlayerPos?: Position;
}

export type ItemEffect = { type: 'heal'; amount: number };

export const EquipmentSlot = {
  MainHand: 'mainHand',
  OffHand: 'offHand',
  Body: 'body',
  Head: 'head',
  Feet: 'feet',
} as const;
export type EquipmentSlot = (typeof EquipmentSlot)[keyof typeof EquipmentSlot];

export interface WeaponStats {
  damageDice: number;
  damageSides: number;
  accuracyBonus: number;
}

export interface ArmorStats {
  acBonus: number;
  evBonus: number;
}

export interface Equippable {
  slot: EquipmentSlot;
  weaponStats?: WeaponStats;
  armorStats?: ArmorStats;
}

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
  equippable?: Equippable;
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

// --- Data Templates ---

export interface ItemTemplate {
  id: string;
  glyph: string;
  fgColor: string;
  name: string;
  item?: { effect: ItemEffect };
  equippable?: Equippable;
}

export interface EnemyTemplate {
  id: string;
  glyph: string;
  fgColor: string;
  name: string;
  attributes: Attributes;
  baseHp: number;
  hpPerStr: number;
  baseAc: number;
  baseEv: number;
  damageDice: number;
  damageSides: number;
  aiType: AI['type'];
}
