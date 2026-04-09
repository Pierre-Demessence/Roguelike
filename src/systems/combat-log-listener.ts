import type { MessageLog } from '@/ui/message-log';
import type { EventBus } from '@/core/event-bus';

export function registerCombatLogListeners(bus: EventBus, log: MessageLog): void {
  bus.on('AttackMissed', (event) => {
    const { attackerName, defenderName, weaponName, hitRoll, targetEv } = event;
    log.add(
      `${attackerName} attacks ${defenderName} with ${weaponName} but misses. (${hitRoll} vs EV ${targetEv})`,
      '#aaa',
    );
  });

  bus.on('DamageTaken', (event) => {
    const { attackerName, defenderName, amount, hitRoll, targetEv, isPlayerAttacker } = event;
    log.add(
      `${attackerName} hits ${defenderName} for ${amount} damage. (${hitRoll} vs EV ${targetEv})`,
      isPlayerAttacker ? '#fff' : '#faa',
    );
  });

  bus.on('EntityDied', (event) => {
    if (event.isPlayer) {
      log.add('You died!', '#f00');
    } else {
      log.add(`${event.name} is dead!`, '#fa0');
    }
  });
}
