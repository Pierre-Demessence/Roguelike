import { describe, expect, it } from 'vitest';

import { EquipmentSlot } from '@/components/equipment';
import { World } from '@/game/world';
import { createTestContext, entity } from '@/test/helpers';

import { playerActionSystem } from './player-action';

function emptyEquipmentSlots() {
  return {
    [EquipmentSlot.Amulet]: null,
    [EquipmentSlot.Body]: null,
    [EquipmentSlot.Cloak]: null,
    [EquipmentSlot.Feet]: null,
    [EquipmentSlot.Hands]: null,
    [EquipmentSlot.Head]: null,
    [EquipmentSlot.MainHand]: null,
    [EquipmentSlot.OffHand]: null,
    [EquipmentSlot.Ring1]: null,
    [EquipmentSlot.Ring2]: null,
  };
}

describe('playerActionSystem', () => {
  it('delegates equipment slot moves to the world action executor', () => {
    const world = new World();
    const playerId = entity(world).at(5, 5).renderable({ name: 'Hero' }).fighter().build();
    const axeId = world.createEntity();
    world.renderables.set(axeId, { name: 'Axe', fgColor: '#ccc', glyph: '/', renderOrder: 2 });
    world.equippables.set(axeId, {
      slot: EquipmentSlot.MainHand,
      weaponStats: {
        accuracyBonus: 0,
        armorPenFlat: 0,
        armorPenPercent: 0,
        baseCritChance: 5,
        blockBypass: 0,
        critMultiplier: 2,
        damageBonus: 0,
        damageDice: 1,
        damageSides: 6,
        twoHanded: false,
      },
    });
    world.inventories.set(playerId, { items: [] });
    world.equipments.set(playerId, { slots: { ...emptyEquipmentSlots(), [EquipmentSlot.MainHand]: axeId } });
    const ctx = createTestContext({
      activeEntityId: playerId,
      pendingAction: { fromSlot: EquipmentSlot.MainHand, toSlot: EquipmentSlot.OffHand, type: 'moveEquipment' },
      playerId,
      world,
    });

    playerActionSystem.run(ctx);

    expect(ctx.pendingAction).toBeNull();
    expect(world.equipments.get(playerId)!.slots[EquipmentSlot.MainHand]).toBeNull();
    expect(world.equipments.get(playerId)!.slots[EquipmentSlot.OffHand]).toBe(axeId);
  });
});
