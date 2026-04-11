import type { MessageLog } from '@/ui/message-log';
import type { EventBus } from '@/ecs/event-bus';
import type { GameEvent } from '@/types/events';

/** Wire up EventBus → MessageLog listeners for all combat/loot/level events. */
export function registerCombatLogListeners(bus: EventBus<GameEvent>, log: MessageLog): void {
  bus.on('AttackMissed', (event) => {
    const { attackerName, defenderName, weaponName, hitRoll, targetEv } = event;
    log.add(
      `${attackerName} attacks ${defenderName} with ${weaponName} but misses.`,
      {
        color: '#aaa',
        category: 'combat',
        importance: 'minor',
        detail: `Roll: ${hitRoll} vs EV ${targetEv} — miss`,
      },
    );
  });

  bus.on('DamageTaken', (event) => {
    const { attackerName, defenderName, amount, hitRoll, targetEv, isPlayerAttacker } = event;
    const importance = amount >= 10 ? 'important' as const : 'normal' as const;
    log.add(
      `${attackerName} hits ${defenderName} for ${amount} damage.`,
      {
        color: isPlayerAttacker ? '#fff' : '#faa',
        category: 'combat',
        importance,
        detail: `Roll: ${hitRoll} vs EV ${targetEv} — ${amount} dmg`,
      },
    );
  });

  bus.on('EntityDied', (event) => {
    if (event.isPlayer) {
      log.add('You died!', { color: '#f00', category: 'combat', importance: 'critical' });
    } else {
      log.add(`${event.name} is dead!`, { color: '#fa0', category: 'combat', importance: 'important' });
    }
  });

  bus.on('ItemPickedUp', (event) => {
    log.add(`Picked up ${event.itemName}.`, { color: '#fd0', category: 'loot' });
  });

  bus.on('ItemUsed', (event) => {
    log.add(`Used ${event.effectType}.`, { color: '#fd0', category: 'loot' });
  });

  bus.on('LevelChanged', (event) => {
    log.add(`Descended to dungeon level ${event.newLevel}.`, {
      color: '#8df',
      category: 'system',
      importance: 'important',
    });
  });
}
