import type { EntityId } from '@/components';
import type { World } from '@/game/world';
import type { GameMap } from '@/map/game-map';
import type { System } from '@/types';

import { AIDef } from '@/components/ai';
import { computeCombatStats, meleeAttack, resetBlocksForTurn } from '@/mechanics/combat';
import { MessageLog } from '@/ui/message-log';

/** Run one AI turn for an entity: track player via line-of-sight, chase last known position, or attack if adjacent. */
export function processAI(
  world: World,
  entityId: EntityId,
  playerId: EntityId,
  map: GameMap,
  _log: MessageLog = new MessageLog(),
): void {
  const ai = world.ais.get(entityId);
  if (!ai || world.dead.has(entityId))
    return;

  resetBlocksForTurn(world, entityId);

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
      basicAI(world, entityId, playerId, map, canSeePlayer);
      break;
    case 'confused':
      break;
  }
}

function basicAI(
  world: World,
  entityId: EntityId,
  playerId: EntityId,
  map: GameMap,
  canSeePlayer: boolean,
): void {
  const ai = world.ais.get(entityId)!;
  const pos = world.positions.get(entityId)!;
  const playerPos = world.positions.get(playerId)!;

  if (canSeePlayer) {
    const dx = playerPos.x - pos.x;
    const dy = playerPos.y - pos.y;
    const distance = Math.sqrt(dx * dx + dy * dy);

    if (distance < 2 && ai.canAttack !== false) {
      const atkStats = computeCombatStats(world, entityId);
      const defStats = computeCombatStats(world, playerId);
      meleeAttack(world, entityId, playerId, atkStats, defStats);
      return;
    }

    if (ai.canMove !== false) {
      chaseTarget(world, entityId, playerPos.x, playerPos.y, map);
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
    chaseTarget(world, entityId, target.x, target.y, map);
  }
}

function chaseTarget(
  world: World,
  entityId: EntityId,
  tx: number,
  ty: number,
  map: GameMap,
): void {
  const pos = world.positions.get(entityId)!;
  const dx = tx - pos.x;
  const dy = ty - pos.y;
  const stepX = Math.sign(dx);
  const stepY = Math.sign(dy);

  if (stepX !== 0 && stepY !== 0) {
    if (tryMove(world, entityId, stepX, stepY, map))
      return;
  }

  if (Math.abs(dx) >= Math.abs(dy)) {
    if (tryMove(world, entityId, stepX, 0, map))
      return;
    if (stepY !== 0)
      tryMove(world, entityId, 0, stepY, map);
  }
  else {
    if (tryMove(world, entityId, 0, stepY, map))
      return;
    if (stepX !== 0)
      tryMove(world, entityId, stepX, 0, map);
  }
}

function tryMove(
  world: World,
  entityId: EntityId,
  dx: number,
  dy: number,
  map: GameMap,
): boolean {
  const pos = world.positions.get(entityId)!;
  const newX = pos.x + dx;
  const newY = pos.y + dy;

  if (map.isBlocked(newX, newY))
    return false;
  if (world.getBlockingAt(newX, newY))
    return false;

  const fromX = pos.x;
  const fromY = pos.y;
  world.move(entityId, newX, newY);
  world.events.emit({
    entityId,
    fromX,
    fromY,
    toX: newX,
    toY: newY,
    type: 'EntityMoved',
  });
  return true;
}

export const aiSystem: System = {
  name: 'AI',
  runAfter: ['PlayerAction'],
  run(ctx) {
    if (ctx.gameState !== 'playing' || ctx.world.dead.has(ctx.playerId))
      return;

    for (const [id] of ctx.world.query(AIDef).without(ctx.world.dead).without(ctx.world.players)) {
      processAI(ctx.world, id, ctx.playerId, ctx.map, ctx.log);
    }
  },
};
