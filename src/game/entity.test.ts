import { describe, expect, it } from 'vitest';

import { EquipmentSlot } from '@/components/equipment';
import { CLASSES } from '@/content/classes';
import { equipStartingItems } from '@/game/entity';
import { World } from '@/game/world';
import { entity } from '@/test/helpers';

describe('equipStartingItems', () => {
  function createPlayerWithEquipment(world: World) {
    const id = entity(world)
      .at(5, 5)
      .renderable()
      .fighter()
      .build();
    world.equipments.set(id, {
      slots: {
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
      },
    });
    world.inventories.set(id, { items: [] });
    return id;
  }

  it('equips all warrior starting items in the correct slots', () => {
    const world = new World();
    const playerId = createPlayerWithEquipment(world);

    equipStartingItems(world, playerId, 'warrior', { x: 5, y: 5 });

    const equip = world.equipments.get(playerId)!;
    expect(equip.slots[EquipmentSlot.MainHand]).not.toBeNull();
    expect(equip.slots[EquipmentSlot.OffHand]).not.toBeNull();
    expect(equip.slots[EquipmentSlot.Body]).not.toBeNull();
    expect(equip.slots[EquipmentSlot.Head]).not.toBeNull();
  });

  it('equips all rogue starting items in the correct slots', () => {
    const world = new World();
    const playerId = createPlayerWithEquipment(world);

    equipStartingItems(world, playerId, 'rogue', { x: 5, y: 5 });

    const equip = world.equipments.get(playerId)!;
    expect(equip.slots[EquipmentSlot.MainHand]).not.toBeNull();
    expect(equip.slots[EquipmentSlot.Feet]).not.toBeNull();
    expect(equip.slots[EquipmentSlot.Hands]).not.toBeNull();
  });

  it('equips all mage starting items in the correct slots', () => {
    const world = new World();
    const playerId = createPlayerWithEquipment(world);

    equipStartingItems(world, playerId, 'mage', { x: 5, y: 5 });

    const equip = world.equipments.get(playerId)!;
    expect(equip.slots[EquipmentSlot.MainHand]).not.toBeNull();
    expect(equip.slots[EquipmentSlot.Body]).not.toBeNull();
    expect(equip.slots[EquipmentSlot.Head]).not.toBeNull();
  });

  it('removes position from equipped items', () => {
    const world = new World();
    const playerId = createPlayerWithEquipment(world);

    equipStartingItems(world, playerId, 'warrior', { x: 5, y: 5 });

    const equip = world.equipments.get(playerId)!;
    for (const itemId of Object.values(equip.slots)) {
      if (itemId !== null) {
        expect(world.positions.has(itemId)).toBe(false);
      }
    }
  });

  it('equipped items have equippable component', () => {
    const world = new World();
    const playerId = createPlayerWithEquipment(world);

    equipStartingItems(world, playerId, 'warrior', { x: 5, y: 5 });

    const equip = world.equipments.get(playerId)!;
    for (const itemId of Object.values(equip.slots)) {
      if (itemId !== null) {
        expect(world.equippables.has(itemId)).toBe(true);
      }
    }
  });

  it('number of equipped items matches class startingEquipment length', () => {
    for (const cls of CLASSES) {
      const world = new World();
      const playerId = createPlayerWithEquipment(world);

      equipStartingItems(world, playerId, cls.id, { x: 5, y: 5 });

      const equip = world.equipments.get(playerId)!;
      const equippedCount = Object.values(equip.slots).filter(id => id !== null).length;
      expect(equippedCount).toBe(cls.startingEquipment.length);
    }
  });

  it('throws on invalid classId', () => {
    const world = new World();
    const playerId = createPlayerWithEquipment(world);

    expect(() => equipStartingItems(world, playerId, 'unknown', { x: 5, y: 5 }))
      .toThrow();
  });
});
