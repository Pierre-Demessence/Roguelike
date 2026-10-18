import type { GameEvent } from '@/types/events';

import { EventBus } from '@pierre/ecs';
import { eid } from '@pierre/ecs/test-utils';
import { describe, expect, it } from 'vitest';

import { buildDamageDetail, registerCombatLogListeners } from '@/game/combat-log-listener';
import { MessageLog } from '@/ui/message-log';

describe('buildDamageDetail', () => {
  const base = {
    blockBypassed: false,
    blocked: false,
    blockReduction: 0,
    critMultiplier: 1,
    effectiveArmor: 0,
    hitChance: 55,
    isCrit: false,
    totalArmor: 0,
  };

  function detail(overrides: {
    blocked?: boolean;
    blockBypassed?: boolean;
    blockReduction?: number;
    critMultiplier?: number;
    effectiveArmor?: number;
    finalDamage: number;
    hitChance?: number;
    isCrit?: boolean;
    preCritDamage: number;
    rawDamage: number;
    totalArmor?: number;
  }): string {
    const o = { ...base, ...overrides };
    if (o.totalArmor === 0 && o.effectiveArmor > 0)
      o.totalArmor = o.effectiveArmor;
    return buildDamageDetail(
      o.hitChance,
      o.preCritDamage,
      o.rawDamage,
      o.finalDamage,
      o.isCrit,
      o.critMultiplier,
      o.blocked,
      o.blockReduction,
      o.blockBypassed,
      o.effectiveArmor,
      o.totalArmor,
    );
  }

  it('clean hit, no reductions', () => {
    expect(detail({ finalDamage: 5, preCritDamage: 5, rawDamage: 5 }))
      .toBe('55% hit — 5 dmg');
  });

  it('hit with armor', () => {
    expect(detail({ effectiveArmor: 5, finalDamage: 3, preCritDamage: 8, rawDamage: 8 }))
      .toBe('55% hit — 8 → 3 dmg (5 armor)');
  });

  it('hit with block + armor', () => {
    expect(detail({
      blocked: true,
      blockReduction: 5,
      effectiveArmor: 5,
      finalDamage: 2,
      preCritDamage: 12,
      rawDamage: 12,
    })).toBe('55% hit — 12 → 7 (5 block) → 2 dmg (5 armor)');
  });

  it('crit, no reductions', () => {
    expect(detail({
      critMultiplier: 1.5,
      finalDamage: 7,
      isCrit: true,
      preCritDamage: 5,
      rawDamage: 7,
    })).toBe('55% hit — 5 → 7 (crit ×1.5) dmg');
  });

  it('crit with armor', () => {
    expect(detail({
      critMultiplier: 1.5,
      effectiveArmor: 5,
      finalDamage: 2,
      isCrit: true,
      preCritDamage: 5,
      rawDamage: 7,
    })).toBe('55% hit — 5 → 7 (crit ×1.5) → 2 dmg (5 armor)');
  });

  it('crit with block + armor', () => {
    expect(detail({
      blocked: true,
      blockReduction: 5,
      critMultiplier: 1.5,
      effectiveArmor: 5,
      finalDamage: 0,
      isCrit: true,
      preCritDamage: 5,
      rawDamage: 7,
    })).toBe('55% hit — 5 → 7 (crit ×1.5) → 2 (5 block) → 0 (5 armor)');
  });

  it('fully blocked', () => {
    expect(detail({
      blocked: true,
      blockReduction: 5,
      finalDamage: 0,
      preCritDamage: 5,
      rawDamage: 5,
    })).toBe('55% hit — 5 → 0 (5 block)');
  });

  it('block overkill', () => {
    expect(detail({
      blocked: true,
      blockReduction: 5,
      finalDamage: 0,
      preCritDamage: 3,
      rawDamage: 3,
    })).toBe('55% hit — 3 → 0 (5 block)');
  });

  it('fully absorbed by armor', () => {
    expect(detail({ effectiveArmor: 8, finalDamage: 0, preCritDamage: 5, rawDamage: 5 }))
      .toBe('55% hit — 5 → 0 (8 armor)');
  });

  it('armor overkill', () => {
    expect(detail({ effectiveArmor: 50, finalDamage: 0, preCritDamage: 8, rawDamage: 8 }))
      .toBe('55% hit — 8 → 0 (50 armor)');
  });

  it('block + armor absorb', () => {
    expect(detail({
      blocked: true,
      blockReduction: 5,
      effectiveArmor: 8,
      finalDamage: 0,
      preCritDamage: 10,
      rawDamage: 10,
    })).toBe('55% hit — 10 → 5 (5 block) → 0 (8 armor)');
  });

  it('crit, fully absorbed by armor', () => {
    expect(detail({
      critMultiplier: 1.5,
      effectiveArmor: 8,
      finalDamage: 0,
      isCrit: true,
      preCritDamage: 3,
      rawDamage: 4,
    })).toBe('55% hit — 3 → 4 (crit ×1.5) → 0 (8 armor)');
  });

  it('armor with pen', () => {
    expect(detail({
      effectiveArmor: 4,
      finalDamage: 4,
      preCritDamage: 8,
      rawDamage: 8,
      totalArmor: 8,
    })).toBe('55% hit — 8 → 4 dmg (8 → 4 armor, pen)');
  });

  it('armor pen + block bypassed', () => {
    expect(detail({
      blockBypassed: true,
      effectiveArmor: 4,
      finalDamage: 4,
      preCritDamage: 8,
      rawDamage: 8,
      totalArmor: 8,
    })).toBe('55% hit — 8 → 4 dmg (8 → 4 armor, pen, block bypassed)');
  });

  it('block bypassed, with armor', () => {
    expect(detail({
      blockBypassed: true,
      effectiveArmor: 5,
      finalDamage: 3,
      preCritDamage: 8,
      rawDamage: 8,
    })).toBe('55% hit — 8 → 3 dmg (5 armor, block bypassed)');
  });

  it('block bypassed, no armor', () => {
    expect(detail({
      blockBypassed: true,
      finalDamage: 8,
      preCritDamage: 8,
      rawDamage: 8,
    })).toBe('55% hit — 8 dmg (block bypassed)');
  });

  it('crit + block bypassed, no armor', () => {
    expect(detail({
      blockBypassed: true,
      critMultiplier: 1.5,
      finalDamage: 7,
      isCrit: true,
      preCritDamage: 5,
      rawDamage: 7,
    })).toBe('55% hit — 5 → 7 (crit ×1.5) dmg (block bypassed)');
  });

  it('crit + block bypassed + armor', () => {
    expect(detail({
      blockBypassed: true,
      critMultiplier: 1.5,
      effectiveArmor: 5,
      finalDamage: 2,
      isCrit: true,
      preCritDamage: 5,
      rawDamage: 7,
    })).toBe('55% hit — 5 → 7 (crit ×1.5) → 2 dmg (5 armor, block bypassed)');
  });

  it('rounds hit chance', () => {
    expect(detail({ finalDamage: 5, hitChance: 72.5, preCritDamage: 5, rawDamage: 5 }))
      .toBe('73% hit — 5 dmg');
  });
});

describe('registerCombatLogListeners', () => {
  function emitEntityDied(bus: EventBus<GameEvent>): void {
    bus.emit({
      name: 'goblin',
      entityId: eid(1),
      isPlayer: false,
      killerId: eid(2),
      type: 'EntityDied',
    });
    bus.flush();
  }

  it('returns a composite unsubscribe that detaches every handler', () => {
    const bus = new EventBus<GameEvent>();
    const log = new MessageLog();

    const detach = registerCombatLogListeners(bus, log);
    emitEntityDied(bus);
    expect(log.messages.length).toBe(1);

    detach();
    emitEntityDied(bus);
    expect(log.messages.length).toBe(1);
  });

  it('repeated register/detach does not stack handlers across reloads', () => {
    const bus = new EventBus<GameEvent>();
    const log = new MessageLog();

    // Simulate: startNewGame → loadFromState → descend (3 attach cycles).
    for (let i = 0; i < 3; i++) {
      const detach = registerCombatLogListeners(bus, log);
      detach();
    }
    const finalDetach = registerCombatLogListeners(bus, log);
    emitEntityDied(bus);
    expect(log.messages.length).toBe(1);

    finalDetach();
  });

  it('logs player XP gain and level-up messages', () => {
    const bus = new EventBus<GameEvent>();
    const log = new MessageLog();

    registerCombatLogListeners(bus, log);
    bus.emit({
      amount: 25,
      entityId: eid(1),
      entityName: 'Hero',
      isPlayer: true,
      totalXp: 25,
      type: 'ExperienceGained',
      xpToNextLevel: 100,
    });
    bus.emit({
      entityId: eid(1),
      entityName: 'Hero',
      gainedStats: { str: 1, wil: 2 },
      isPlayer: true,
      newLevel: 2,
      previousLevel: 1,
      type: 'EntityLeveledUp',
    });
    bus.flush();

    expect(log.messages.map(m => m.text)).toContain('Gained 25 XP.');
    expect(log.messages.map(m => m.text)).toContain('You reached level 2! +1 STR, +2 WIL');
  });

  it('does not log non-player progression messages', () => {
    const bus = new EventBus<GameEvent>();
    const log = new MessageLog();

    registerCombatLogListeners(bus, log);
    bus.emit({
      amount: 25,
      entityId: eid(2),
      entityName: 'Orc',
      isPlayer: false,
      totalXp: 25,
      type: 'ExperienceGained',
      xpToNextLevel: 100,
    });
    bus.emit({
      entityId: eid(2),
      entityName: 'Orc',
      gainedStats: { str: 1 },
      isPlayer: false,
      newLevel: 2,
      previousLevel: 1,
      type: 'EntityLeveledUp',
    });
    bus.flush();

    expect(log.messages).toHaveLength(0);
  });
});
