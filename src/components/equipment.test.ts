import { describe, expect, it } from 'vitest';

import { EquipmentSlot, EquippableDef } from './equipment';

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
});
