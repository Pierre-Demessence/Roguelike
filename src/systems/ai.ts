import type { EventBus } from '@pierre/ecs/event-bus';

import type { ActionContext } from './action-executor';
import type { EntityId } from '@/components';
import type { World } from '@/game/world';
import type { GameMap } from '@/map/game-map';
import type { System } from '@/types';
import type { GameEvent } from '@/types/events';

import { AIDef } from '@/components/ai';
import { FighterDef } from '@/components/fighter';
import { PositionDef } from '@/components/position';
import { resetBlocksForTurn } from '@/mechanics/combat';
import { MessageLog } from '@/ui/message-log';

import { executeWorldAction } from './action-executor';

/** Run one AI turn for an entity: track player via line-of-sight, chase last known position, or attack if adjacent. */
export function processAI(
  world: World,
  events: EventBus<GameEvent>,
  entityId: EntityId,
  playerId: EntityId,
  map: GameMap,
  log: MessageLog = new MessageLog(),
): void {
  const ai = world.ais.get(entityId);
  if (!ai || world.dead.has(entityId))
    return;

  resetBlocksForTurn(world, entityId);

  const ctx: ActionContext = { entityId, events, log, map, world };

  const pos = world.positions.get(entityId)!;
  const playerPos = world.positions.get(playerId)!;

  const canSeePlayer = map.isInBounds(playerPos.x, playerPos.y)
    && map.isInBounds(pos.x, pos.y)
    && !!map.tiles[playerPos.y][playerPos.x].visible
    && !!map.tiles[pos.y][pos.x].visible;

  if (canSeePlayer) {
    ai.lastKnownPlayerPos = { ...playerPos };
  }

  if (!canSeePlayer && !ai.lastKnownPlayerPos)
    return;

  switch (ai.type) {
    case 'basic':
      basicAI(ctx, playerId, canSeePlayer);
      break;
    case 'confused':
      break;
  }
}

function basicAI(
  ctx: ActionContext,
  playerId: EntityId,
  canSeePlayer: boolean,
): void {
  const ai = ctx.world.ais.get(ctx.entityId)!;
  const pos = ctx.world.positions.get(ctx.entityId)!;
  const playerPos = ctx.world.positions.get(playerId)!;

  if (canSeePlayer) {
    const dx = playerPos.x - pos.x;
    const dy = playerPos.y - pos.y;
    const distance = Math.sqrt(dx * dx + dy * dy);

    if (distance < 2 && ai.canAttack !== false) {
      executeWorldAction(ctx, { dx: Math.sign(dx), dy: Math.sign(dy), type: 'move' });
      return;
    }

    if (ai.canMove !== false) {
      chaseTarget(ctx, playerPos.x, playerPos.y);
    }
    return;
  }

  const target = ai.lastKnownPlayerPos;
  if (!target)
    return;

  if (pos.x === target.x && pos.y === target.y) {
    ai.lastKnownPlayerPos = undefined;
    return;
  }

  if (ai.canMove !== false) {
    chaseTarget(ctx, target.x, target.y);
  }
}

function chaseTarget(
  ctx: ActionContext,
  tx: number,
  ty: number,
): void {
  const pos = ctx.world.positions.get(ctx.entityId)!;
  const dx = tx - pos.x;
  const dy = ty - pos.y;
  const stepX = Math.sign(dx);
  const stepY = Math.sign(dy);

  if (stepX !== 0 && stepY !== 0) {
    if (tryMove(ctx, stepX, stepY))
      return;
  }

  if (Math.abs(dx) >= Math.abs(dy)) {
    if (tryMove(ctx, stepX, 0))
      return;
    if (stepY !== 0)
      tryMove(ctx, 0, stepY);
  }
  else {
    if (tryMove(ctx, 0, stepY))
      return;
    if (stepX !== 0)
      tryMove(ctx, stepX, 0);
  }
}

// Pre-check for blocking entities to avoid bump-attacking allies during chase
function tryMove(
  ctx: ActionContext,
  dx: number,
  dy: number,
): boolean {
  const pos = ctx.world.positions.get(ctx.entityId)!;
  const nx = pos.x + dx;
  const ny = pos.y + dy;

  if (ctx.map.isBlocked(nx, ny))
    return false;
  if (ctx.world.getBlockingAt(nx, ny) !== undefined)
    return false;

  return executeWorldAction(ctx, { dx, dy, type: 'move' }) === 'ok';
}

export const aiSystem: System = {
  name: 'AI',
  reads: [AIDef, PositionDef, FighterDef],
  runAfter: ['PlayerAction'],
  writes: [PositionDef, FighterDef],
  run(ctx) {
    if (ctx.gameState !== 'playing' || ctx.world.dead.has(ctx.playerId))
      return;

    for (const [id] of ctx.world.query(AIDef).without(ctx.world.dead).without(ctx.world.players)) {
      processAI(ctx.world, ctx.events, id, ctx.playerId, ctx.map, ctx.log);
    }
  },
};
