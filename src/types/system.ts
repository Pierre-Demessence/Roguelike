import type { EntityId } from '@/components';
import type { ActionType } from './actions';
import type { GameMap } from '@/map/game-map';
import type { MessageLog } from '@/ui/message-log';
import type { BaseRenderer } from '@/rendering/base-renderer';
import type { World } from '@/game/world';
import type { SchedulableSystem } from '@/ecs/scheduler';

export type GameState = 'menu' | 'playing' | 'paused' | 'dead';

/** Per-tick context passed to each system — set pendingAction to null after consuming it. */
export interface TurnContext {
  world: World;
  playerId: EntityId;
  map: GameMap;
  log: MessageLog;
  renderer: BaseRenderer;
  dungeonLevel: number;
  gameState: GameState;
  pendingAction: ActionType | null;
  requestDescend: () => void;
}

export interface System extends SchedulableSystem<TurnContext> {}
