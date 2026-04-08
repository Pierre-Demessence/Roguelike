import type { Entity } from './types';
import type { GameMap } from './game-map';
import type { MessageLog } from './message-log';
import { meleeAttack } from './combat';

export function processAI(
  entity: Entity,
  player: Entity,
  map: GameMap,
  entities: Entity[],
  log: MessageLog,
): void {
  if (!entity.ai || entity.isDead) return;

  // Monsters only act if the player can see them
  const tile = map.tiles[entity.position.y]?.[entity.position.x];
  if (!tile?.visible) return;

  switch (entity.ai.type) {
    case 'basic':
      basicAI(entity, player, map, entities, log);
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
): void {
  const dx = player.position.x - entity.position.x;
  const dy = player.position.y - entity.position.y;
  const distance = Math.sqrt(dx * dx + dy * dy);

  if (distance < 2) {
    meleeAttack(entity, player, log);
    return;
  }

  const stepX = Math.sign(dx);
  const stepY = Math.sign(dy);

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
