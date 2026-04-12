import type { EventBus } from '@/ecs/event-bus';
import type { GameEvent } from '@/types/events';
import type { MessageLog } from '@/ui/message-log';

/** Wire up EventBus → MessageLog listeners for all combat/loot/level events. */
export function registerCombatLogListeners(bus: EventBus<GameEvent>, log: MessageLog): void {
  bus.on('AttackMissed', (event) => {
    const { attackerName, defenderName, hitChance, weaponName } = event;
    log.add(
      `${attackerName} attacks ${defenderName} with ${weaponName} but misses.`,
      {
        category: 'combat',
        color: '#aaa',
        detail: `${Math.round(hitChance)}% hit chance — miss`,
        importance: 'minor',
      },
    );
  });

  bus.on('DamageTaken', (event) => {
    const { amount, attackerName, blocked, blockReduction, defenderName, isCrit, isPlayerAttacker } = event;
    const importance = amount >= 10 ? 'important' as const : 'normal' as const;
    let detail = `${amount} dmg`;
    if (isCrit)
      detail = `CRIT! ${detail}`;
    if (blocked)
      detail += ` (blocked ${blockReduction})`;
    log.add(
      `${attackerName} hits ${defenderName} for ${amount} damage.`,
      {
        category: 'combat',
        color: isPlayerAttacker ? '#fff' : '#faa',
        detail,
        importance,
      },
    );
  });

  bus.on('EntityDied', (event) => {
    if (event.isPlayer) {
      log.add('You died!', { category: 'combat', color: '#f00', importance: 'critical' });
    }
    else {
      log.add(`${event.name} is dead!`, { category: 'combat', color: '#fa0', importance: 'important' });
    }
  });

  bus.on('ItemPickedUp', (event) => {
    log.add(`Picked up ${event.itemName}.`, { category: 'loot', color: '#fd0' });
  });

  bus.on('ItemUsed', (event) => {
    log.add(`Used ${event.effectType}.`, { category: 'loot', color: '#fd0' });
  });

  bus.on('LevelChanged', (event) => {
    log.add(`Descended to dungeon level ${event.newLevel}.`, {
      category: 'system',
      color: '#8df',
      importance: 'important',
    });
  });
}
