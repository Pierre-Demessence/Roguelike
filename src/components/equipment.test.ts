import { describe, expect, it } from 'vitest';

import { canEquipToSlot, EquipmentSlot, EquippableDef, getEquippableSlots } from './equipment';

describe('equippableDef modifier fields', () => {
  it('defaults missing enhancement and enchantment ids for old saves', () => {
    const eq = EquippableDef.deserialize({ slot: EquipmentSlot.Ring1 }, 'equippables[0]');
    expect(eq.enhancement).toBeUndefined();
    expect(eq.enchantmentIds).toBeUndefined();
  });

  it('deserializes enhancement and enchantment ids', () => {
    const eq = EquippableDef.deserialize({ enchantmentIds: ['ofStrength'], enhancement: 2, slot: EquipmentSlot.MainHand }, 'equippables[0]');
    expect(eq.enhancement).toBe(2);
    expect(eq.enchantmentIds).toEqual(['ofStrength']);
  });

  it('rejects enhancement values outside 0..9', () => {
    expect(() => EquippableDef.deserialize({ enhancement: 10, slot: EquipmentSlot.Body }, 'equippables[0]')).toThrow('0 to 9');
    expect(() => EquippableDef.deserialize({ enhancement: 1.5, slot: EquipmentSlot.Body }, 'equippables[0]')).toThrow('0 to 9');
  });

  it('round-trips ranged weapon fields (range, accuracyFalloffPerTile)', () => {
    const original = {
      slot: EquipmentSlot.MainHand,
      weaponStats: {
        accuracyBonus: 1,
        accuracyFalloffPerTile: 5,
        armorPenFlat: 0,
        armorPenPercent: 0,
        baseCritChance: 5,
        blockBypass: 0,
        critMultiplier: 2,
        damageBonus: 0,
        damageDice: 1,
        damageSides: 6,
        range: 6,
        twoHanded: false,
      },
    };
    const serialized = EquippableDef.serialize(original);
    const eq = EquippableDef.deserialize(serialized, 'equippables[0]');
    expect(eq.weaponStats?.range).toBe(6);
    expect(eq.weaponStats?.accuracyFalloffPerTile).toBe(5);
  });

  it('defaults missing range/accuracyFalloffPerTile to undefined for old saves', () => {
    const eq = EquippableDef.deserialize({
      slot: EquipmentSlot.MainHand,
      weaponStats: {
        accuracyBonus: 0,
        armorPenFlat: 0,
        armorPenPercent: 0,
        baseCritChance: 0,
        blockBypass: 0,
        critMultiplier: 2,
        damageBonus: 0,
        damageDice: 1,
        damageSides: 6,
        twoHanded: false,
      },
    }, 'equippables[0]');
    expect(eq.weaponStats?.range).toBeUndefined();
    expect(eq.weaponStats?.accuracyFalloffPerTile).toBeUndefined();
  });
});

describe('hand-slot compatibility helpers', () => {
  it('allows one-handed weapons in either hand', () => {
    const equippable = {
      slot: EquipmentSlot.MainHand,
      weaponStats: {
        accuracyBonus: 0,
        armorPenFlat: 0,
        armorPenPercent: 0,
        baseCritChance: 0,
        blockBypass: 0,
        critMultiplier: 2,
        damageBonus: 0,
        damageDice: 1,
        damageSides: 6,
        twoHanded: false,
      },
    };

    expect(getEquippableSlots(equippable)).toEqual([EquipmentSlot.MainHand, EquipmentSlot.OffHand]);
    expect(canEquipToSlot(equippable, EquipmentSlot.MainHand)).toBe(true);
    expect(canEquipToSlot(equippable, EquipmentSlot.OffHand)).toBe(true);
  });

  it('allows shields in either hand', () => {
    const equippable = {
      shieldStats: { blockChance: 30, blockValue: 2, maxBlocksPerTurn: 1 },
      slot: EquipmentSlot.OffHand,
    };

    expect(getEquippableSlots(equippable)).toEqual([EquipmentSlot.MainHand, EquipmentSlot.OffHand]);
    expect(canEquipToSlot(equippable, EquipmentSlot.MainHand)).toBe(true);
    expect(canEquipToSlot(equippable, EquipmentSlot.OffHand)).toBe(true);
  });

  it('keeps two-handed weapons canonical to main hand', () => {
    const equippable = {
      slot: EquipmentSlot.MainHand,
      weaponStats: {
        accuracyBonus: 0,
        armorPenFlat: 0,
        armorPenPercent: 0,
        baseCritChance: 0,
        blockBypass: 0,
        critMultiplier: 2,
        damageBonus: 0,
        damageDice: 2,
        damageSides: 6,
        twoHanded: true,
      },
    };

    expect(getEquippableSlots(equippable)).toEqual([EquipmentSlot.MainHand]);
    expect(canEquipToSlot(equippable, EquipmentSlot.MainHand)).toBe(true);
    expect(canEquipToSlot(equippable, EquipmentSlot.OffHand)).toBe(false);
  });

  it('allows rings in either ring slot', () => {
    const equippable = { slot: EquipmentSlot.Ring1 };

    expect(getEquippableSlots(equippable)).toEqual([EquipmentSlot.Ring1, EquipmentSlot.Ring2]);
    expect(canEquipToSlot(equippable, EquipmentSlot.Ring1)).toBe(true);
    expect(canEquipToSlot(equippable, EquipmentSlot.Ring2)).toBe(true);
    expect(canEquipToSlot(equippable, EquipmentSlot.Amulet)).toBe(false);
  });
});
