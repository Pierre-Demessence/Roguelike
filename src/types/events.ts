import type { EntityId } from '@/components';

export interface EntityMovedEvent {
  type: 'EntityMoved';
  entityId: EntityId;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
}

/** Fired after damage is applied — hitRoll and targetEv are the final modified values used in the hit check. */
export interface DamageTakenEvent {
  type: 'DamageTaken';
  entityId: EntityId;
  attackerId: EntityId;
  amount: number;
  newHp: number;
  attackerName: string;
  defenderName: string;
  weaponName: string;
  hitRoll: number;
  targetEv: number;
  isPlayerAttacker: boolean;
}

/** Fired when an attack misses — hitRoll is dexMod + weaponAccuracy + d20, targetEv includes equipment. */
export interface AttackMissedEvent {
  type: 'AttackMissed';
  attackerId: EntityId;
  defenderId: EntityId;
  attackerName: string;
  defenderName: string;
  weaponName: string;
  hitRoll: number;
  targetEv: number;
  isPlayerAttacker: boolean;
}

export interface EntityDiedEvent {
  type: 'EntityDied';
  entityId: EntityId;
  killerId: EntityId;
  isPlayer: boolean;
  name: string;
}

export interface ItemPickedUpEvent {
  type: 'ItemPickedUp';
  entityId: EntityId;
  itemId: EntityId;
  itemName: string;
}

export interface ItemUsedEvent {
  type: 'ItemUsed';
  entityId: EntityId;
  itemId: EntityId;
  effectType: string;
}

export interface LevelChangedEvent {
  type: 'LevelChanged';
  newLevel: number;
}

export type GameEvent =
  | EntityMovedEvent
  | DamageTakenEvent
  | AttackMissedEvent
  | EntityDiedEvent
  | ItemPickedUpEvent
  | ItemUsedEvent
  | LevelChangedEvent;

export type GameEventType = GameEvent['type'];
