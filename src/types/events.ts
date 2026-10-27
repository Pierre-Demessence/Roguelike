import type { EntityId } from '@/components';
import type { Attributes } from '@/components/fighter';

export interface EntityMovedEvent {
  entityId: EntityId;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  type: 'EntityMoved';
}

/** Fired after damage is applied. */
export interface DamageTakenEvent {
  amount: number;
  attackerId: EntityId;
  attackerName: string;
  blockBypassed: boolean;
  blocked: boolean;
  blockReduction: number;
  critMultiplier: number;
  defenderName: string;
  effectiveArmor: number;
  entityId: EntityId;
  hitChance: number;
  isCrit: boolean;
  isPlayerAttacker: boolean;
  negatedBy: 'armor' | 'block' | 'resist' | null;
  newHp: number;
  preCritDamage: number;
  rawDamage: number;
  totalArmor: number;
  type: 'DamageTaken';
  weaponName: string;
}

/** Fired when an attack misses. */
export interface AttackMissedEvent {
  attackerId: EntityId;
  attackerName: string;
  defenderId: EntityId;
  defenderName: string;
  hitChance: number;
  isPlayerAttacker: boolean;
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

/** Fired when an entity puts an item from its inventory on the floor. */
export interface ItemDroppedEvent {
  entityId: EntityId;
  itemId: EntityId;
  itemName: string;
  type: 'ItemDropped';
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

export interface ExperienceGainedEvent {
  amount: number;
  entityId: EntityId;
  entityName: string;
  isPlayer: boolean;
  totalXp: number;
  type: 'ExperienceGained';
  xpToNextLevel: number;
}

export interface EntityLeveledUpEvent {
  entityId: EntityId;
  entityName: string;
  gainedStats: Partial<Record<keyof Attributes, number>>;
  isPlayer: boolean;
  newLevel: number;
  previousLevel: number;
  type: 'EntityLeveledUp';
}

export interface GoldPickedUpEvent {
  amount: number;
  entityId: EntityId;
  goldId: EntityId;
  totalGold: number;
  type: 'GoldPickedUp';
}

export interface TickCompletedEvent {
  turnNumber: number;
  turnSpent: boolean;
  type: 'TickCompleted';
}

export interface ItemThrownEvent {
  // For thrown items: did the item land on the intended tile (DEX accuracy roll)?
  // For ranged weapon shots: did the projectile hit a fighter on its trajectory?
  // Reused for both ranged and throw V1; may split into a dedicated event in V2.
  accurate: boolean;
  itemId: EntityId;
  itemName: string;
  landingX: number;
  landingY: number;
  targetX: number;
  targetY: number;
  throwerId: EntityId;
  type: 'ItemThrown';
}

export type GameEvent
  = | EntityMovedEvent
    | DamageTakenEvent
    | AttackMissedEvent
    | EntityDiedEvent
    | EntityLeveledUpEvent
    | ExperienceGainedEvent
    | GoldPickedUpEvent
    | ItemDroppedEvent
    | ItemPickedUpEvent
    | ItemThrownEvent
    | ItemUsedEvent
    | LevelChangedEvent
    | TickCompletedEvent;

export type GameEventType = GameEvent['type'];
