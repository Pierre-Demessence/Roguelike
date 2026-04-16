import { describe, expect, it } from 'vitest';

import { World } from '@/game/world';
import {
  EncumbranceTier,
  getCarryCapacity,
  getEncumbranceInfo,
  getEncumbranceTier,
  getItemWeight,
  getTotalWeight,
  wouldExceedHardCeiling,
} from '@/mechanics/weight';
import { entity } from '@/test/helpers';

function addItem(world: World, weight: number) {
  const id = world.createEntity();
  world.itemInfos.set(id, { category: 'junk', weight });
  return id;
}

describe('getCarryCapacity', () => {
  it('returns BASE_CARRY (60) with 10 STR', () => {
    const world = new World();
    const id = entity(world).fighter().build();
    expect(getCarryCapacity(world, id)).toBe(60);
  });

  it('increases with STR above 10', () => {
    const world = new World();
    const id = entity(world).fighter({ attributes: { agi: 10, con: 10, dex: 10, int: 10, lck: 10, per: 10, str: 14, wil: 10 } }).build();
    expect(getCarryCapacity(world, id)).toBe(60 + 4 * 5);
  });

  it('decreases with STR below 10', () => {
    const world = new World();
    const id = entity(world).fighter({ attributes: { agi: 10, con: 10, dex: 10, int: 10, lck: 10, per: 10, str: 6, wil: 10 } }).build();
    expect(getCarryCapacity(world, id)).toBe(60 + (-4) * 5);
  });

  it('returns BASE_CARRY for entities without fighter', () => {
    const world = new World();
    const id = world.createEntity();
    expect(getCarryCapacity(world, id)).toBe(60);
  });
});

describe('getItemWeight', () => {
  it('returns weight from itemInfos', () => {
    const world = new World();
    const id = addItem(world, 5.5);
    expect(getItemWeight(world, id)).toBe(5.5);
  });

  it('returns 0 for entities without itemInfos', () => {
    const world = new World();
    const id = world.createEntity();
    expect(getItemWeight(world, id)).toBe(0);
  });
});

describe('getTotalWeight', () => {
  it('sums inventory items', () => {
    const world = new World();
    const bearer = entity(world).fighter().build();
    const i1 = addItem(world, 3);
    const i2 = addItem(world, 7);
    world.inventories.set(bearer, { items: [i1, i2] });
    expect(getTotalWeight(world, bearer)).toBe(10);
  });

  it('sums equipped items', () => {
    const world = new World();
    const bearer = entity(world).fighter().build();
    const sword = addItem(world, 4);
    world.equipments.set(bearer, {
      slots: { amulet: null, body: null, cloak: null, feet: null, hands: null, head: null, mainHand: sword, offHand: null, ring1: null, ring2: null },
    });
    expect(getTotalWeight(world, bearer)).toBe(4);
  });

  it('sums both inventory and equipment', () => {
    const world = new World();
    const bearer = entity(world).fighter().build();
    const sword = addItem(world, 4);
    const potion = addItem(world, 1);
    world.equipments.set(bearer, {
      slots: { amulet: null, body: null, cloak: null, feet: null, hands: null, head: null, mainHand: sword, offHand: null, ring1: null, ring2: null },
    });
    world.inventories.set(bearer, { items: [potion] });
    expect(getTotalWeight(world, bearer)).toBe(5);
  });

  it('returns 0 with no inventory or equipment', () => {
    const world = new World();
    const bearer = world.createEntity();
    expect(getTotalWeight(world, bearer)).toBe(0);
  });
});

describe('getEncumbranceTier', () => {
  it('returns None when under capacity', () => {
    expect(getEncumbranceTier(50, 60)).toBe(EncumbranceTier.None);
  });

  it('returns None at exactly 100%', () => {
    expect(getEncumbranceTier(60, 60)).toBe(EncumbranceTier.None);
  });

  it('returns Burdened above 100%', () => {
    expect(getEncumbranceTier(61, 60)).toBe(EncumbranceTier.Burdened);
  });

  it('returns Strained above 133%', () => {
    expect(getEncumbranceTier(80, 60)).toBe(EncumbranceTier.Strained);
  });

  it('returns Overloaded above 166%', () => {
    expect(getEncumbranceTier(100, 60)).toBe(EncumbranceTier.Overloaded);
  });

  it('returns Overloaded when capacity is 0', () => {
    expect(getEncumbranceTier(1, 0)).toBe(EncumbranceTier.Overloaded);
  });
});

describe('getEncumbranceInfo', () => {
  it('none tier has no penalties', () => {
    const info = getEncumbranceInfo(30, 60);
    expect(info.tier).toBe(EncumbranceTier.None);
    expect(info.accuracyPenalty).toBe(0);
    expect(info.evPenalty).toBe(0);
    expect(info.canMove).toBe(true);
    expect(info.canPickUp).toBe(true);
  });

  it('burdened tier has -1 EV only', () => {
    const info = getEncumbranceInfo(61, 60);
    expect(info.tier).toBe(EncumbranceTier.Burdened);
    expect(info.accuracyPenalty).toBe(0);
    expect(info.evPenalty).toBe(-1);
    expect(info.canMove).toBe(true);
  });

  it('strained tier has -1 acc and -3 EV', () => {
    const info = getEncumbranceInfo(80, 60);
    expect(info.tier).toBe(EncumbranceTier.Strained);
    expect(info.accuracyPenalty).toBe(-1);
    expect(info.evPenalty).toBe(-3);
  });

  it('overloaded tier blocks movement and pickup', () => {
    const info = getEncumbranceInfo(100, 60);
    expect(info.tier).toBe(EncumbranceTier.Overloaded);
    expect(info.canMove).toBe(false);
    expect(info.canPickUp).toBe(false);
  });
});

describe('wouldExceedHardCeiling', () => {
  it('returns false when within ceiling', () => {
    expect(wouldExceedHardCeiling(50, 10, 60)).toBe(false);
  });

  it('returns false at exactly 200%', () => {
    expect(wouldExceedHardCeiling(110, 10, 60)).toBe(false);
  });

  it('returns true when exceeding 200%', () => {
    expect(wouldExceedHardCeiling(115, 10, 60)).toBe(true);
  });
});
