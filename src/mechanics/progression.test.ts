import type { EntityId } from '@/components';
import type { Fighter } from '@/components/fighter';
import type { GameEvent } from '@/types/events';
import type { Race } from '@/types/race';

import { EventBus } from '@pierre/ecs/event-bus';
import { describe, expect, it } from 'vitest';

import { EquipmentSlot } from '@/components/equipment';
import { deriveMaxHp, deriveMaxMp } from '@/content/builders';
import { content, getAllRaces, getRace } from '@/content/registry';
import { World } from '@/game/world';
import { getEffectiveMaxima } from '@/mechanics/effective-attributes';
import { entity } from '@/test/helpers';

import {
  attributesAtLevel,
  awardKillExperience,
  grantExperience,
  xpRequiredForNextLevel,
  xpRewardForKill,
} from './progression';

function sumGains(gains: Partial<Record<keyof Fighter['attributes'], number>>): number {
  return Object.values(gains).reduce((sum, value) => sum + (value ?? 0), 0);
}

function cloneRace(race: Race): Race {
  return {
    ...race,
    baseStats: { ...race.baseStats },
    statGrowth: { ...race.statGrowth },
    weightedStatGrowth: race.weightedStatGrowth
      ? {
          ...race.weightedStatGrowth,
          excludedStats: race.weightedStatGrowth.excludedStats
            ? [...race.weightedStatGrowth.excludedStats]
            : undefined,
        }
      : undefined,
  };
}

function withPatchedRace(raceId: string, patch: (race: Race) => Race, run: () => void): void {
  const baseline = getAllRaces().map(cloneRace);
  const patched = baseline.map(race => race.id === raceId ? patch(cloneRace(race)) : race);
  content.registerRaces(patched);
  try {
    run();
  }
  finally {
    content.registerRaces(baseline);
  }
}

function createFighter(
  world: World,
  name: string,
  overrides: Partial<Fighter> = {},
): EntityId {
  const raceId = overrides.raceId ?? 'human';
  const race = getRace(raceId);
  const level = overrides.level ?? 1;
  const attributes = overrides.attributes ?? { ...race.baseStats };
  const maxHp = overrides.maxHp ?? deriveMaxHp(raceId, attributes, level);
  const maxMp = overrides.maxMp ?? deriveMaxMp(raceId, attributes, level);

  return entity(world)
    .at(0, 0)
    .renderable({ name })
    .fighter({
      ...overrides,
      attributes,
      hp: overrides.hp ?? maxHp,
      level,
      maxHp,
      maxMp,
      mp: overrides.mp ?? maxMp,
      raceId,
      statGrowthCarry: overrides.statGrowthCarry ?? {},
      xp: overrides.xp ?? 0,
    })
    .build();
}

describe('progression helpers', () => {
  it('computes XP thresholds and kill rewards', () => {
    expect(xpRequiredForNextLevel(1)).toBe(100);
    expect(xpRequiredForNextLevel(3)).toBe(200);

    expect(xpRewardForKill(1)).toBe(25);
    expect(xpRewardForKill(4)).toBe(100);
  });
});

describe('attributesAtLevel', () => {
  it('returns the race baseline at level 1, without sharing the race object', () => {
    const race = getRace('troll');
    const attributes = attributesAtLevel(race, 1);
    expect(attributes).toEqual(race.baseStats);
    expect(attributes).not.toBe(race.baseStats);
  });

  it('matches a player of the same race who levelled up from level 1', () => {
    for (const race of getAllRaces()) {
      const world = new World();
      const events = new EventBus<GameEvent>();
      const id = createFighter(world, race.id, { raceId: race.id });
      const fighter = world.fighters.get(id)!;
      for (let level = 2; level <= 12; level++) {
        grantExperience(world, events, id, xpRequiredForNextLevel(fighter.level));
        expect(fighter.level).toBe(level);
        expect(attributesAtLevel(race, level), `${race.id} at level ${level}`).toEqual(fighter.attributes);
      }
    }
  });
});

describe('grantExperience', () => {
  it('uses weighted baseStats growth when race.statGrowth is empty', () => {
    const world = new World();
    const events = new EventBus<GameEvent>();
    const id = createFighter(world, 'Hero');

    const result = grantExperience(world, events, id, xpRequiredForNextLevel(1));
    const fighter = world.fighters.get(id)!;

    expect(result.gainedLevels).toBe(1);
    expect(fighter.level).toBe(2);

    // Human base stats are all 10; weighted fallback excludes PER/LCK by default.
    expect(fighter.attributes.str).toBe(11);
    expect(fighter.attributes.dex).toBe(11);
    expect(fighter.attributes.int).toBe(11);
    expect(fighter.attributes.con).toBe(11);
    expect(fighter.attributes.agi).toBe(11);
    expect(fighter.attributes.wil).toBe(11);
    expect(fighter.attributes.per).toBe(10);
    expect(fighter.attributes.lck).toBe(10);

    expect(fighter.maxHp).toBeGreaterThan(deriveMaxHp('human', getRace('human').baseStats, 1));
    expect(fighter.maxMp).toBeGreaterThan(deriveMaxMp('human', getRace('human').baseStats, 1));
    expect(fighter.xp).toBe(0);
  });

  it('raises HP and MP to the new effective maxima when gear boosts CON and INT', () => {
    const world = new World();
    const events = new EventBus<GameEvent>();
    const id = createFighter(world, 'Hero');
    const conRing = world.createEntity();
    const intRing = world.createEntity();
    world.equippables.set(conRing, { enchantmentIds: ['ofConstitution'], slot: EquipmentSlot.Ring1 });
    world.equippables.set(intRing, { enchantmentIds: ['ofIntelligence'], slot: EquipmentSlot.Ring2 });
    world.equipments.set(id, {
      slots: {
        amulet: null,
        body: null,
        cloak: null,
        feet: null,
        hands: null,
        head: null,
        mainHand: null,
        offHand: null,
        ring1: conRing,
        ring2: intRing,
      },
    });
    const fighter = world.fighters.get(id)!;
    const before = getEffectiveMaxima(world, id);
    fighter.hp = before.maxHp;
    fighter.mp = before.maxMp;

    grantExperience(world, events, id, xpRequiredForNextLevel(1));

    const after = getEffectiveMaxima(world, id);
    expect(after.maxHp).toBeGreaterThan(before.maxHp);
    expect(fighter.hp).toBe(after.maxHp);
    expect(fighter.mp).toBe(after.maxMp);
  });

  it('uses explicit statGrowth when configured on race', () => {
    withPatchedRace('human', (race) => {
      race.statGrowth = { con: 1, str: 2 };
      return race;
    }, () => {
      const world = new World();
      const events = new EventBus<GameEvent>();
      const id = createFighter(world, 'Hero');

      grantExperience(world, events, id, xpRequiredForNextLevel(1));
      const fighter = world.fighters.get(id)!;

      expect(fighter.level).toBe(2);
      expect(fighter.attributes.str).toBe(12);
      expect(fighter.attributes.con).toBe(11);
      expect(fighter.attributes.dex).toBe(10);
      expect(fighter.attributes.per).toBe(10);
      expect(fighter.attributes.lck).toBe(10);
    });
  });

  it('treats zero-only explicit statGrowth as explicit and skips weighted fallback', () => {
    withPatchedRace('human', (race) => {
      race.statGrowth = { dex: 0, str: 0 };
      return race;
    }, () => {
      const world = new World();
      const events = new EventBus<GameEvent>();
      const id = createFighter(world, 'Hero');

      grantExperience(world, events, id, xpRequiredForNextLevel(1));
      const fighter = world.fighters.get(id)!;

      expect(fighter.level).toBe(2);
      expect(fighter.attributes.str).toBe(10);
      expect(fighter.attributes.dex).toBe(10);
      expect(fighter.attributes.int).toBe(10);
      expect(fighter.attributes.con).toBe(10);
      expect(fighter.attributes.agi).toBe(10);
      expect(fighter.attributes.wil).toBe(10);
      expect(fighter.attributes.per).toBe(10);
      expect(fighter.attributes.lck).toBe(10);
    });
  });

  it('applies weightedStatGrowth overrides with stable total points and carry over levels', () => {
    withPatchedRace('human', (race) => {
      race.baseStats = { ...race.baseStats, con: 10, str: 12 };
      race.statGrowth = {};
      race.weightedStatGrowth = {
        disparity: 1,
        excludedStats: ['agi', 'dex', 'int', 'lck', 'per', 'wil'],
        pointsPerLevel: 6,
      };
      return race;
    }, () => {
      const world = new World();
      const events = new EventBus<GameEvent>();
      const id = createFighter(world, 'Hero');

      const first = grantExperience(world, events, id, xpRequiredForNextLevel(1));
      const second = grantExperience(world, events, id, xpRequiredForNextLevel(2));
      const fighter = world.fighters.get(id)!;

      expect(sumGains(first.gainedStats)).toBe(6);
      expect(sumGains(second.gainedStats)).toBe(6);
      expect(fighter.attributes.str).toBeGreaterThan(fighter.attributes.con);
    });
  });

  it('emits ExperienceGained before EntityLeveledUp when a gain causes level-up', () => {
    const world = new World();
    const events = new EventBus<GameEvent>();
    const order: string[] = [];

    events.on('ExperienceGained', () => order.push('ExperienceGained'));
    events.on('EntityLeveledUp', () => order.push('EntityLeveledUp'));

    const id = createFighter(world, 'Hero');
    grantExperience(world, events, id, xpRequiredForNextLevel(1));
    events.flush();

    expect(order[0]).toBe('ExperienceGained');
    expect(order[1]).toBe('EntityLeveledUp');
  });
});

describe('awardKillExperience', () => {
  it('awards XP from target level and emits ExperienceGained', () => {
    const world = new World();
    const events = new EventBus<GameEvent>();
    const captured: GameEvent[] = [];

    events.on('ExperienceGained', event => captured.push(event));
    events.on('EntityLeveledUp', event => captured.push(event));

    const killerId = createFighter(world, 'Hero', { level: 1, xp: 0 });
    const targetId = createFighter(world, 'Orc', { level: 3 });

    awardKillExperience(world, events, killerId, targetId);
    events.flush();

    const killer = world.fighters.get(killerId)!;
    expect(killer.level).toBe(1);
    expect(killer.xp).toBe(75);

    const xpEvents = captured.filter(event => event.type === 'ExperienceGained');
    const levelEvents = captured.filter(event => event.type === 'EntityLeveledUp');
    expect(xpEvents).toHaveLength(1);
    expect(levelEvents).toHaveLength(0);
  });

  it('levels up from kill XP and carries overflow XP', () => {
    const world = new World();
    const events = new EventBus<GameEvent>();
    const captured: GameEvent[] = [];

    events.on('ExperienceGained', event => captured.push(event));
    events.on('EntityLeveledUp', event => captured.push(event));

    const killerId = createFighter(world, 'Hero', { level: 1, xp: 0 });
    const targetId = createFighter(world, 'Troll', { level: 5 });

    const before = world.fighters.get(killerId)!;
    const oldMaxHp = before.maxHp;
    const oldMaxMp = before.maxMp;

    awardKillExperience(world, events, killerId, targetId);
    events.flush();

    const killer = world.fighters.get(killerId)!;
    expect(killer.level).toBe(2);
    expect(killer.xp).toBe(25);
    expect(killer.maxHp).toBeGreaterThan(oldMaxHp);
    expect(killer.maxMp).toBeGreaterThan(oldMaxMp);

    const xpEvents = captured.filter(event => event.type === 'ExperienceGained');
    const levelEvents = captured.filter(event => event.type === 'EntityLeveledUp');
    expect(xpEvents).toHaveLength(1);
    expect(levelEvents).toHaveLength(1);
  });
});
