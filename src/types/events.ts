import type { EntityId } from '@/components';

export interface EntityMovedEvent {
  entityId: EntityId;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  type: 'EntityMoved';
}

/** Fired after damage is applied — hitRoll and targetEv are the final modified values used in the hit check. */
export interface DamageTakenEvent {
  amount: number;
  attackerId: EntityId;
  attackerName: string;
  defenderName: string;
  entityId: EntityId;
  hitRoll: number;
  isPlayerAttacker: boolean;
  newHp: number;
  targetEv: number;
  type: 'DamageTaken';
  weaponName: string;
}

/** Fired when an attack misses — hitRoll is dexMod + weaponAccuracy + d20, targetEv includes equipment. */
export interface AttackMissedEvent {
  attackerId: EntityId;
  attackerName: string;
  defenderId: EntityId;
  defenderName: string;
  hitRoll: number;
  isPlayerAttacker: boolean;
  targetEv: number;
  type: 'AttackMissed';
  weaponName: string;
}

export interface EntityDiedEvent {
  name: string;
  entityId: EntityId;
  isPlayer: boolean;
  killerId: EntityId;
  type: 'EntityDied';
}

export interface ItemPickedUpEvent {
  entityId: EntityId;
  itemId: EntityId;
  itemName: string;
  type: 'ItemPickedUp';
}

export interface ItemUsedEvent {
  effectType: string;
  entityId: EntityId;
  itemId: EntityId;
  type: 'ItemUsed';
}

export interface LevelChangedEvent {
  newLevel: number;
  type: 'LevelChanged';
}

export type GameEvent
  = | EntityMovedEvent
    | DamageTakenEvent
    | AttackMissedEvent
    | EntityDiedEvent
    | ItemPickedUpEvent
    | ItemUsedEvent
    | LevelChangedEvent;

export type GameEventType = GameEvent['type'];
