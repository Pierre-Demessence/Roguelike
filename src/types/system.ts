import type { EntityId } from '../components';
import type { ActionType } from './actions';
import type { GameMap } from '../map/game-map';
import type { MessageLog } from '../ui/message-log';
import type { Renderer } from '../rendering/renderer';
import type { World } from '../world';

export type GameState = 'playing' | 'dead';

export interface TurnContext {
  world: World;
  playerId: EntityId;
  map: GameMap;
  log: MessageLog;
  renderer: Renderer;
  dungeonLevel: number;
  gameState: GameState;
  pendingAction: ActionType | null;
  requestDescend: () => void;
}

export interface System {
  readonly name: string;
  run(ctx: TurnContext): void;
}
