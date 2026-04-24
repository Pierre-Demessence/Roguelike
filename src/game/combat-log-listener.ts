import type { EventBus } from '@pierre/ecs/event-bus';

import type { GameEvent } from '@/types/events';
import type { MessageLog } from '@/ui/message-log';

type StepKind = 'crit' | 'reduction' | 'start';
interface PipelineStep { kind: StepKind; note?: string; value: number }

const ATTRIBUTE_LABELS: Record<string, string> = {
  agi: 'AGI',
  con: 'CON',
  dex: 'DEX',
  int: 'INT',
  lck: 'LCK',
  per: 'PER',
  str: 'STR',
  wil: 'WIL',
};

function formatStatGains(gains: Partial<Record<string, number>>): string {
  const entries = Object.entries(gains)
    .filter(([, value]) => value != null && value > 0)
    .map(([key, value]) => `+${value!} ${ATTRIBUTE_LABELS[key] ?? key.toUpperCase()}`);
  return entries.join(', ');
}

export function buildDamageDetail(
  hitChance: number,
  preCritDamage: number,
  rawDamage: number,
  finalDamage: number,
  isCrit: boolean,
  critMultiplier: number,
  blocked: boolean,
  blockReduction: number,
  blockBypassed: boolean,
  effectiveArmor: number,
  totalArmor: number,
): string {
  const pct = `${Math.round(hitChance)}% hit`;
  const steps: PipelineStep[] = [];
  let cursor = preCritDamage;

  steps.push({ kind: 'start', value: cursor });

  if (isCrit) {
    cursor = rawDamage;
    steps.push({ kind: 'crit', note: `crit ×${critMultiplier}`, value: cursor });
  }

  if (blocked) {
    cursor = Math.max(0, cursor - blockReduction);
    steps.push({ kind: 'reduction', note: `${blockReduction} block`, value: cursor });
  }

  const hasArmor = effectiveArmor > 0;
  const penTriggered = totalArmor > effectiveArmor;
  let armorNote: string;
  if (penTriggered) {
    armorNote = blockBypassed
      ? `${totalArmor} → ${effectiveArmor} armor, pen, block bypassed`
      : `${totalArmor} → ${effectiveArmor} armor, pen`;
  }
  else {
    armorNote = blockBypassed
      ? `${effectiveArmor} armor, block bypassed`
      : `${effectiveArmor} armor`;
  }

  if (hasArmor && (cursor > 0 || !blocked)) {
    steps.push({ kind: 'reduction', note: armorNote, value: finalDamage });
  }

  // "block bypassed" with no armor: note doesn't change the value, so attach to existing trace
  const bypassOnly = blockBypassed && !hasArmor;

  if (steps.length === 1 && !bypassOnly)
    return `${pct} — ${finalDamage} dmg`;
  if (steps.length === 1 && bypassOnly)
    return `${pct} — ${finalDamage} dmg (block bypassed)`;

  const showDmg = finalDamage > 0;
  const parts: string[] = [];
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i]!;
    const isLast = i === steps.length - 1;

    if (!isLast || !showDmg) {
      parts.push(step.note ? `${step.value} (${step.note})` : `${step.value}`);
    }
    else if (step.kind === 'crit') {
      parts.push(`${step.value} (${step.note}) dmg`);
    }
    else if (step.note) {
      parts.push(`${step.value} dmg (${step.note})`);
    }
    else {
      parts.push(`${step.value} dmg`);
    }
  }

  const trace = `${pct} — ${parts.join(' → ')}`;
  return bypassOnly ? `${trace} (block bypassed)` : trace;
}

/**
 * Wire up EventBus → MessageLog listeners for all combat/loot/level events.
 * Returns a composite unsubscribe function that detaches every registered
 * handler — call it before re-attaching on a world swap to avoid stacking
 * duplicate handlers on a Game-lifetime bus.
 */
export function registerCombatLogListeners(bus: EventBus<GameEvent>, log: MessageLog): () => void {
  const offs: Array<() => void> = [];

  offs.push(bus.on('AttackMissed', (event) => {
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
  }));

  offs.push(bus.on('DamageTaken', (event) => {
    const {
      amount,
      attackerName,
      blockBypassed,
      blocked,
      blockReduction,
      critMultiplier,
      defenderName,
      effectiveArmor,
      hitChance,
      isCrit,
      isPlayerAttacker,
      negatedBy,
      preCritDamage,
      rawDamage,
      totalArmor,
      weaponName,
    } = event;

    const importance = amount >= 10 ? 'important' as const : 'normal' as const;
    const verb = isCrit ? 'critically hits' : 'hits';
    const withWeapon = weaponName ? ` with ${weaponName}` : '';
    const negationSuffix: Record<string, string> = {
      armor: ' but the attack was shrugged off.',
      block: ' but the attack was blocked.',
      resist: ' but the attack was resisted.',
    };
    const mainText = negatedBy
      ? `${attackerName} ${verb} ${defenderName}${withWeapon}${negationSuffix[negatedBy]}`
      : `${attackerName} ${verb} ${defenderName}${withWeapon} for ${amount} damage.`;

    const detail = buildDamageDetail(
      hitChance,
      preCritDamage,
      rawDamage,
      amount,
      isCrit,
      critMultiplier,
      blocked,
      blockReduction,
      blockBypassed,
      effectiveArmor,
      totalArmor,
    );

    log.add(mainText, {
      category: 'combat',
      color: isPlayerAttacker ? '#fff' : '#faa',
      detail,
      importance,
    });
  }));

  offs.push(bus.on('EntityDied', (event) => {
    if (event.isPlayer) {
      log.add('You died!', { category: 'combat', color: '#f00', importance: 'critical' });
    }
    else {
      log.add(`${event.name} is dead!`, { category: 'combat', color: '#fa0', importance: 'important' });
    }
  }));

  offs.push(bus.on('ItemPickedUp', (event) => {
    log.add(`Picked up ${event.itemName}.`, { category: 'loot', color: '#fd0' });
  }));

  offs.push(bus.on('GoldPickedUp', (event) => {
    log.add(`Picked up ${event.amount} gold. (Total: ${event.totalGold})`, { category: 'loot', color: '#fd0' });
  }));

  offs.push(bus.on('ItemUsed', (event) => {
    log.add(`Used ${event.effectType}.`, { category: 'loot', color: '#fd0' });
  }));

  offs.push(bus.on('LevelChanged', (event) => {
    log.add(`Descended to dungeon level ${event.newLevel}.`, {
      category: 'system',
      color: '#8df',
      importance: 'important',
    });
  }));

  offs.push(bus.on('ExperienceGained', (event) => {
    if (!event.isPlayer)
      return;

    log.add(`Gained ${event.amount} XP.`, {
      category: 'system',
      color: '#7cf',
      detail: `XP ${event.totalXp}/${event.xpToNextLevel} to next level`,
      importance: 'normal',
    });
  }));

  offs.push(bus.on('EntityLeveledUp', (event) => {
    if (!event.isPlayer)
      return;

    const gains = formatStatGains(event.gainedStats);
    const text = gains.length > 0
      ? `You reached level ${event.newLevel}! ${gains}`
      : `You reached level ${event.newLevel}!`;

    log.add(text, {
      category: 'system',
      color: '#6f6',
      importance: 'important',
    });
  }));

  return () => {
    for (const off of offs) off();
  };
}
