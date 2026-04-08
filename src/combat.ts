import type { Entity } from './types';
import type { MessageLog } from './message-log';
import { RenderOrder } from './types';

export function meleeAttack(attacker: Entity, defender: Entity, log: MessageLog): void {
  if (!attacker.fighter || !defender.fighter || defender.isDead) return;

  const damage = attacker.fighter.attack - defender.fighter.defense;

  if (damage > 0) {
    defender.fighter.hp -= damage;
    log.add(
      `${attacker.renderable.name} attacks ${defender.renderable.name} for ${damage} damage.`,
      attacker.isPlayer ? '#fff' : '#faa',
    );
    if (defender.fighter.hp <= 0) {
      kill(defender, log);
    }
  } else {
    log.add(
      `${attacker.renderable.name} attacks ${defender.renderable.name} but does no damage.`,
      '#aaa',
    );
  }
}

function kill(entity: Entity, log: MessageLog): void {
  if (entity.isPlayer) {
    log.add('You died!', '#f00');
  } else {
    log.add(`${entity.renderable.name} is dead!`, '#fa0');
  }

  entity.renderable.glyph = '%';
  entity.renderable.fgColor = '#f00';
  entity.renderable.renderOrder = RenderOrder.Corpse;
  entity.renderable.name = `remains of ${entity.renderable.name}`;
  entity.isDead = true;
  entity.blocksMovement = false;
  entity.ai = undefined;
}
