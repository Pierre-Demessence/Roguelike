import type { EventBus } from '@pierre/ecs/event-bus';
import type { RandomFn } from '@pierre/ecs/modules/rng';
import type { SchedulableSystem } from '@pierre/ecs/scheduler';

import type { ActionType } from './actions';
import type { EntityId } from '@/components';
import type { World } from '@/game/world';
import type { GameMap } from '@/map/game-map';
import type { SaveMode } from '@/persistence/save-mode';
import type { BaseRenderer } from '@/rendering/base-renderer';
import type { GameEvent } from '@/types/events';
import type { MessageLog } from '@/ui/message-log';

export type GameState = 'menu' | 'playing' | 'paused' | 'dead';

export interface CharacterCreationOptions {
  name: string;
  classId?: string;
  mode: SaveMode;
  raceId: string;
  /** World seed of the run; a fresh one is drawn when omitted. Used by tests and the simulation harness. */
  seed?: number;
}

/** Per-tick context passed to each system — set pendingAction to null after consuming it. */
export interface TurnContext {
  /** Entity with ActiveTurnTag — receives player input this tick. */
  activeEntityId: EntityId;
  dungeonLevel: number;
  /** Session-level event bus — owned by Game, survives world swaps. */
  events: EventBus<GameEvent>;
  gameState: GameState;
  log: MessageLog;
  map: GameMap;
  pendingAction: ActionType | null;
  /** PlayerTag entity (the hero) — used for FOV, AI targeting, death checks, UI. */
  playerId: EntityId;
  renderer: BaseRenderer;
  /** The rolls of this tick, derived from the world seed and turn number; shared by player action, AI and regen in scheduler order. */
  rng: RandomFn;
  /** True once the player's world action returned 'ok' this tick; gates the monsters' turn. */
  turnSpent: boolean;
  world: World;
  requestDescend: () => void;
}

export interface System extends SchedulableSystem<TurnContext> {}
