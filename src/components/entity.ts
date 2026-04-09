import type { EntityId, Position } from './position';
import type { Renderable } from './renderable';
import type { Fighter } from './fighter';
import type { AI } from './ai';
import type { ItemComponent } from './item';
import type { Equippable } from './equipment';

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
