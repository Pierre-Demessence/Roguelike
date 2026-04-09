import type { Entity, EquipmentSlot } from '../components';
import type { GameMap } from '../map/game-map';
import type { MessageLog } from '../ui/message-log';
import { meleeAttack, computeCombatStats } from './combat';

export function processAI(
  entity: Entity,
  player: Entity,
  map: GameMap,
  entities: Entity[],
  log: MessageLog,
  playerEquipment: Partial<Record<EquipmentSlot, Entity | null>>,
): void {
  if (!entity.ai || entity.isDead) return;

  const canSeePlayer = map.tiles[player.position.y]?.[player.position.x]?.visible
    && map.tiles[entity.position.y]?.[entity.position.x]?.visible;

  if (canSeePlayer) {
    entity.ai.lastKnownPlayerPos = { ...player.position };
  }

  // Act if they can see the player OR have a last known position to chase
  if (!canSeePlayer && !entity.ai.lastKnownPlayerPos) return;

  switch (entity.ai.type) {
    case 'basic':
      basicAI(entity, player, map, entities, log, canSeePlayer, playerEquipment);
      break;
    case 'confused':
      break;
  }
}

function basicAI(
  entity: Entity,
  player: Entity,
  map: GameMap,
  entities: Entity[],
  log: MessageLog,
  canSeePlayer: boolean,
  playerEquipment: Partial<Record<EquipmentSlot, Entity | null>>,
): void {
  // If visible, chase the player directly
  if (canSeePlayer) {
    const dx = player.position.x - entity.position.x;
    const dy = player.position.y - entity.position.y;
    const distance = Math.sqrt(dx * dx + dy * dy);

    if (distance < 2) {
      const atkStats = computeCombatStats(entity.fighter!, {});
      const defStats = computeCombatStats(player.fighter!, playerEquipment);
      meleeAttack(entity, player, log, atkStats, defStats, {});
      return;
    }

    chaseTarget(entity, player.position.x, player.position.y, map, entities);
    return;
  }

  // Can't see player — chase last known position
  const target = entity.ai!.lastKnownPlayerPos;
  if (!target) return;

  if (entity.position.x === target.x && entity.position.y === target.y) {
    // Reached last known position, player not here — give up
    entity.ai!.lastKnownPlayerPos = undefined;
    return;
  }

  chaseTarget(entity, target.x, target.y, map, entities);
}

function chaseTarget(
  entity: Entity,
  tx: number,
  ty: number,
  map: GameMap,
  entities: Entity[],
): void {
  const dx = tx - entity.position.x;
  const dy = ty - entity.position.y;
  const stepX = Math.sign(dx);
  const stepY = Math.sign(dy);

  // Diagonal first when both components are non-zero
  if (stepX !== 0 && stepY !== 0) {
    if (tryMove(entity, stepX, stepY, map, entities)) return;
  }

  // Cardinal fallback
  if (Math.abs(dx) >= Math.abs(dy)) {
    if (tryMove(entity, stepX, 0, map, entities)) return;
    if (stepY !== 0 && tryMove(entity, 0, stepY, map, entities)) return;
  } else {
    if (tryMove(entity, 0, stepY, map, entities)) return;
    if (stepX !== 0 && tryMove(entity, stepX, 0, map, entities)) return;
  }
}

function tryMove(
  entity: Entity,
  dx: number,
  dy: number,
  map: GameMap,
  entities: Entity[],
): boolean {
  const newX = entity.position.x + dx;
  const newY = entity.position.y + dy;

  if (map.isBlocked(newX, newY)) return false;
  if (map.getBlockingEntityAt(newX, newY, entities)) return false;

  entity.position.x = newX;
  entity.position.y = newY;
  return true;
}
