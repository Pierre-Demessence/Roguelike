import type { EventBus } from '@pierre/ecs/event-bus';
import type { RandomFn } from '@pierre/ecs/modules/rng';

import type { ActionContext } from './action-executor';
import type { EntityId } from '@/components';
import type { World } from '@/game/world';
import type { GameMap } from '@/map/game-map';
import type { System } from '@/types';
import type { GameEvent } from '@/types/events';

import { PositionDef, VisionDef } from '@/components';
import { AIDef } from '@/components/ai';
import { FighterDef } from '@/components/fighter';
import { resetBlocksForTurn } from '@/mechanics/combat';
import { findMapPath } from '@/mechanics/map-pathfinding';
import { MessageLog } from '@/ui/message-log';

import { executeWorldAction } from './action-executor';

/** Run one AI turn for an entity: track player via line-of-sight, chase last known position, or attack if adjacent. */
export function processAI(
  world: World,
  events: EventBus<GameEvent>,
  entityId: EntityId,
  playerId: EntityId,
  map: GameMap,
  rng: RandomFn,
  log: MessageLog = new MessageLog(),
): void {
  const ai = world.ais.get(entityId);
  if (!ai || world.dead.has(entityId))
    return;

  resetBlocksForTurn(world, entityId);

  const ctx: ActionContext = { entityId, events, log, map, rng, world };

  const pos = world.positions.get(entityId)!;
  const playerPos = world.positions.get(playerId)!;

  const playerVision = world.visions.get(playerId);
  const inBounds = map.isInBounds(playerPos.x, playerPos.y) && map.isInBounds(pos.x, pos.y);
  const canSeePlayer = inBounds
    && !!playerVision
    && playerVision.visible[playerPos.y * playerVision.width + playerPos.x] !== 0
    && playerVision.visible[pos.y * playerVision.width + pos.x] !== 0;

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

/**
 * Step one tile toward `(tx, ty)` using {@link findMapPath}. Falls back
 * to greedy direction stepping when no path is available (target
 * temporarily boxed in) so the monster at least turns the right way
 * until the obstruction clears.
 */
function chaseTarget(
  ctx: ActionContext,
  tx: number,
  ty: number,
): void {
  const pos = ctx.world.positions.get(ctx.entityId)!;

  const path = findMapPath(ctx.map, { x: pos.x, y: pos.y }, { x: tx, y: ty });
  if (path && path.length > 0) {
    const next = path[0];
    const dx = next.x - pos.x;
    const dy = next.y - pos.y;
    if (tryMove(ctx, dx, dy))
      return;
  }

  // Fallback: greedy single-step in case of a blocker (e.g. ally on the
  // path) so behavior degrades gracefully instead of freezing.
  const dx = Math.sign(tx - pos.x);
  const dy = Math.sign(ty - pos.y);
  if (dx !== 0 && dy !== 0) {
    if (tryMove(ctx, dx, dy))
      return;
  }
  if (Math.abs(tx - pos.x) >= Math.abs(ty - pos.y)) {
    if (tryMove(ctx, dx, 0))
      return;
    if (dy !== 0)
      tryMove(ctx, 0, dy);
  }
  else {
    if (tryMove(ctx, 0, dy))
      return;
    if (dx !== 0)
      tryMove(ctx, dx, 0);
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
  reads: [AIDef, PositionDef, FighterDef, VisionDef],
  runAfter: ['FOV'],
  writes: [PositionDef, FighterDef],
  runIf: ctx => ctx.turnSpent,
  run(ctx) {
    if (ctx.gameState !== 'playing' || ctx.world.dead.has(ctx.playerId))
      return;

    // Snapshot first: killing an entity adds DeadTag, which the query filters on, and the engine
    // throws in DEV on a structural change during iteration.
    const ids: EntityId[] = [];
    for (const [id] of ctx.world.query(AIDef).without(ctx.world.dead).without(ctx.world.players))
      ids.push(id);
    // Query order follows archetype creation order, which a load rebuilds differently; ids keep the draws of `ctx.rng` the same after a load.
    ids.sort((a, b) => a - b);

    for (const id of ids) {
      processAI(ctx.world, ctx.events, id, ctx.playerId, ctx.map, ctx.rng, ctx.log);
      if (ctx.world.dead.has(ctx.playerId))
        break;
    }
  },
};
