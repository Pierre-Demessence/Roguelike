import { describe, expect, it } from 'vitest';

import { EquipmentSlot } from '@/components/equipment';
import { getRace } from '@/content/registry';
import { World } from '@/game/world';
import { pBaseRace, pEquippable } from '@/mechanics/power/p';
import { entity } from '@/test/helpers';

import {
  computeFloorRealizedPower,
  getCalibratedD0,
  pEquippableFromEntity,
  pFighterFromEntity,
} from './entity-p';

import '@/content/loader';

const HUMAN_BASE_STATS = { agi: 10, con: 10, dex: 10, int: 10, lck: 10, per: 10, str: 10, wil: 10 };

describe('pfighterfromentity', () => {
  it('returns 0 for an entity without a fighter component', () => {
    const world = new World();
    const eid = entity(world).build();
    expect(pFighterFromEntity(world, eid)).toBe(0);
  });

  it('returns at least the racial baseline for an unequipped human at level 1', () => {
    const world = new World();
    const eid = entity(world).fighter().build();
    const expected = pBaseRace(getRace('human'), 1);
    expect(pFighterFromEntity(world, eid)).toBeCloseTo(expected, 6);
  });

  it('grows with level via pBaseRace', () => {
    const world = new World();
    const a = entity(world).fighter({ level: 1 }).build();
    const b = entity(world).fighter({ level: 5 }).build();
    expect(pFighterFromEntity(world, b)).toBeGreaterThan(pFighterFromEntity(world, a));
  });
});

describe('pequippablefromentity', () => {
  it('returns 0 for an entity without an equippable', () => {
    const world = new World();
    const eid = entity(world).build();
    expect(pEquippableFromEntity(world, eid)).toBe(0);
  });

  it('returns a positive value for an iron longsword spawn', () => {
    const world = new World();
    const eid = world.createEntity();
    world.equippables.set(eid, {
      slot: EquipmentSlot.MainHand,
      weaponStats: {
        accuracyBonus: 1,
        armorPenFlat: 0,
        armorPenPercent: 0,
        baseCritChance: 0.05,
        blockBypass: 0,
        critMultiplier: 2,
        damageBonus: 1,
        damageDice: 1,
        damageSides: 8,
        twoHanded: false,
      },
    });
    expect(pEquippableFromEntity(world, eid)).toBeGreaterThan(0);
  });

  it('does not double-count stat enchantments already applied to item stats', () => {
    const world = new World();
    const eid = world.createEntity();
    const equippable = {
      enchantmentIds: ['vicious'],
      slot: EquipmentSlot.MainHand,
      weaponStats: {
        accuracyBonus: 0,
        armorPenFlat: 0,
        armorPenPercent: 0,
        baseCritChance: 5,
        blockBypass: 0,
        critMultiplier: 2.25,
        damageBonus: 0,
        damageDice: 1,
        damageSides: 6,
        twoHanded: false,
      },
    };
    world.equippables.set(eid, equippable);
    expect(pEquippableFromEntity(world, eid)).toBeCloseTo(pEquippable(equippable), 6);
  });
});

describe('computefloorrealizedpower', () => {
  it('excludes the player from enemies and the dead from both sides', () => {
    const world = new World();
    const player = entity(world).fighter({ attributes: HUMAN_BASE_STATS }).tagged('player').build();
    const alive = entity(world).fighter({ attributes: HUMAN_BASE_STATS }).build();
    entity(world).fighter({ attributes: HUMAN_BASE_STATS }).tagged('dead').build();

    const realized = computeFloorRealizedPower(world, player);
    expect(realized.enemyCount).toBe(1);
    expect(realized.enemies).toBeCloseTo(pFighterFromEntity(world, alive), 6);
    expect(realized.hazards).toBe(0);
  });

  it('only counts equippables that have a position (i.e. on the floor)', () => {
    const world = new World();
    const player = entity(world).fighter().tagged('player').build();

    const onFloor = world.createEntity();
    world.positions.set(onFloor, { x: 1, y: 1 });
    world.equippables.set(onFloor, {
      armorStats: { acBonus: 2, evBonus: 0 },
      slot: EquipmentSlot.Body,
    });

    const equipped = world.createEntity();
    world.equippables.set(equipped, {
      armorStats: { acBonus: 2, evBonus: 0 },
      slot: EquipmentSlot.Body,
    });

    const realized = computeFloorRealizedPower(world, player);
    expect(realized.lootCount).toBe(1);
    expect(realized.loot).toBeCloseTo(pEquippableFromEntity(world, onFloor), 6);
  });

  it('returns zeros for an empty world', () => {
    const world = new World();
    const player = entity(world).fighter().tagged('player').build();
    const realized = computeFloorRealizedPower(world, player);
    expect(realized.enemies).toBe(0);
    expect(realized.enemyCount).toBe(0);
    expect(realized.loot).toBe(0);
    expect(realized.lootCount).toBe(0);
    expect(realized.hazards).toBe(0);
  });
});

describe('getcalibratedd0', () => {
  it('returns the same calibration on repeated calls (memoized)', () => {
    const a = getCalibratedD0();
    const b = getCalibratedD0();
    expect(a).toBe(b);
  });

  it('produces a different result when alpha changes', () => {
    const a = getCalibratedD0(1.0);
    const b = getCalibratedD0(0.5);
    expect(a).not.toBe(b);
    expect(b.D_0).toBeCloseTo(a.D_0 * 0.5, 6);
  });
});
