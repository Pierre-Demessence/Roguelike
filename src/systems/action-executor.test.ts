import type { ActionContext } from '@/systems/action-executor';

import { describe, expect, it } from 'vitest';

import { EquipmentSlot } from '@/components/equipment';
import { World } from '@/game/world';
import { executeWorldAction } from '@/systems/action-executor';
import { createTestMap, entity } from '@/test/helpers';
import { TileType } from '@/types/tile';
import { MessageLog } from '@/ui/message-log';

function makeCtx(world: World, entityId: number, extras: Partial<ActionContext> = {}): ActionContext {
  return {
    entityId,
    log: new MessageLog(),
    map: createTestMap(),
    world,
    ...extras,
  };
}

describe('executeWorldAction', () => {
  describe('move', () => {
    it('moves entity to new position', () => {
      const world = new World();
      const id = entity(world).at(5, 5).renderable().build();
      const ctx = makeCtx(world, id);

      const result = executeWorldAction(ctx, { dx: 1, dy: 0, type: 'move' });

      expect(result).toBe('ok');
      expect(world.positions.get(id)).toEqual({ x: 6, y: 5 });
    });

    it('returns blocked when wall', () => {
      const world = new World();
      const map = createTestMap();
      map.setTile(6, 5, TileType.Wall);
      const id = entity(world).at(5, 5).renderable().build();
      const ctx = makeCtx(world, id, { map });

      const result = executeWorldAction(ctx, { dx: 1, dy: 0, type: 'move' });

      expect(result).toBe('blocked');
      expect(world.positions.get(id)).toEqual({ x: 5, y: 5 });
    });

    it('bump-attacks blocking entity', () => {
      const world = new World();
      const attacker = entity(world).at(5, 5).fighter().renderable().build();
      const defender = entity(world).at(6, 5).fighter().renderable().build();
      world.blockers.add(defender);
      const ctx = makeCtx(world, attacker);

      const result = executeWorldAction(ctx, { dx: 1, dy: 0, type: 'move' });

      expect(result).toBe('ok');
      expect(world.positions.get(attacker)).toEqual({ x: 5, y: 5 });
    });

    it('returns missing-component without Position', () => {
      const world = new World();
      const id = world.createEntity();
      const ctx = makeCtx(world, id);

      const result = executeWorldAction(ctx, { dx: 1, dy: 0, type: 'move' });

      expect(result).toBe('missing-component');
    });
  });

  describe('wait', () => {
    it('always returns ok', () => {
      const world = new World();
      const id = world.createEntity();
      const ctx = makeCtx(world, id);

      expect(executeWorldAction(ctx, { type: 'wait' })).toBe('ok');
    });
  });

  describe('pickup', () => {
    it('picks up item from floor', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).renderable().build();
      world.inventories.set(actor, { items: [] });

      const item = world.createEntity();
      world.positions.set(item, { x: 5, y: 5 });
      world.renderables.set(item, { name: 'Sword', fgColor: '#fff', glyph: '/', renderOrder: 1 });
      world.itemInfos.set(item, { category: 'consumable', weight: 0 });
      world.itemEffects.set(item, { effect: { amount: 0, type: 'heal' } });

      const ctx = makeCtx(world, actor);
      const result = executeWorldAction(ctx, { type: 'pickup' });

      expect(result).toBe('ok');
      expect(world.inventories.get(actor)!.items).toContain(item);
      expect(world.positions.has(item)).toBe(false);
    });

    it('returns missing-component without Inventory', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).renderable().build();
      const ctx = makeCtx(world, actor);

      const result = executeWorldAction(ctx, { type: 'pickup' });

      expect(result).toBe('missing-component');
    });

    it('returns invalid when no items on floor', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).renderable().build();
      world.inventories.set(actor, { items: [] });
      const ctx = makeCtx(world, actor);

      const result = executeWorldAction(ctx, { type: 'pickup' });

      expect(result).toBe('invalid');
    });

    it('picks up targeted item when multiple on floor', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).renderable().build();
      world.inventories.set(actor, { items: [] });

      const club = world.createEntity();
      world.positions.set(club, { x: 5, y: 5 });
      world.renderables.set(club, { name: 'Club', fgColor: '#fff', glyph: '/', renderOrder: 1 });
      world.itemInfos.set(club, { category: 'equipment', weight: 0 });

      const sword = world.createEntity();
      world.positions.set(sword, { x: 5, y: 5 });
      world.renderables.set(sword, { name: 'Sword', fgColor: '#fff', glyph: '/', renderOrder: 1 });
      world.itemInfos.set(sword, { category: 'equipment', weight: 0 });

      const ctx = makeCtx(world, actor);
      const result = executeWorldAction(ctx, { targetId: sword, type: 'pickup' });

      expect(result).toBe('ok');
      expect(world.inventories.get(actor)!.items).toContain(sword);
      expect(world.inventories.get(actor)!.items).not.toContain(club);
      expect(world.positions.has(club)).toBe(true);
      expect(world.positions.has(sword)).toBe(false);
    });
  });

  describe('dropItem', () => {
    it('drops item to floor at entity position', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).renderable().build();
      const item = world.createEntity();
      world.renderables.set(item, { name: 'Potion', fgColor: '#f00', glyph: '!', renderOrder: 2 });
      world.inventories.set(actor, { items: [item] });

      const ctx = makeCtx(world, actor);
      const result = executeWorldAction(ctx, { itemIndex: 0, type: 'dropItem' });

      expect(result).toBe('ok');
      expect(world.inventories.get(actor)!.items).toHaveLength(0);
      expect(world.positions.get(item)).toEqual({ x: 5, y: 5 });
    });

    it('returns missing-component without Inventory', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).renderable().build();
      const ctx = makeCtx(world, actor);

      const result = executeWorldAction(ctx, { itemIndex: 0, type: 'dropItem' });

      expect(result).toBe('missing-component');
    });

    it('returns invalid for out-of-range index', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).renderable().build();
      world.inventories.set(actor, { items: [] });
      const ctx = makeCtx(world, actor);

      const result = executeWorldAction(ctx, { itemIndex: 0, type: 'dropItem' });

      expect(result).toBe('invalid');
    });
  });

  describe('equipToSlot', () => {
    it('equips item from inventory to slot', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).fighter().renderable().build();
      const sword = world.createEntity();
      world.renderables.set(sword, { name: 'Iron Sword', fgColor: '#ccc', glyph: '/', renderOrder: 2 });
      world.equippables.set(sword, {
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

      world.inventories.set(actor, { items: [sword] });
      world.equipments.set(actor, {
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

      const ctx = makeCtx(world, actor);
      const result = executeWorldAction(ctx, { itemIndex: 0, slot: EquipmentSlot.MainHand, type: 'equipToSlot' });

      expect(result).toBe('ok');
      expect(world.equipments.get(actor)!.slots[EquipmentSlot.MainHand]).toBe(sword);
      expect(world.inventories.get(actor)!.items).toHaveLength(0);
    });

    it('returns missing-component without Equipment', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).fighter().renderable().build();
      const sword = world.createEntity();
      world.equippables.set(sword, { slot: EquipmentSlot.MainHand });
      world.inventories.set(actor, { items: [sword] });
      const ctx = makeCtx(world, actor);

      const result = executeWorldAction(ctx, { itemIndex: 0, slot: EquipmentSlot.MainHand, type: 'equipToSlot' });

      expect(result).toBe('missing-component');
    });
  });

  describe('unequip', () => {
    it('moves equipped item back to inventory', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).fighter().renderable().build();
      const helm = world.createEntity();
      world.renderables.set(helm, { name: 'Iron Helm', fgColor: '#ccc', glyph: '[', renderOrder: 2 });

      world.inventories.set(actor, { items: [] });
      world.equipments.set(actor, {
        slots: {
          [EquipmentSlot.Amulet]: null,
          [EquipmentSlot.Body]: null,
          [EquipmentSlot.Cloak]: null,
          [EquipmentSlot.Feet]: null,
          [EquipmentSlot.Hands]: null,
          [EquipmentSlot.Head]: helm,
          [EquipmentSlot.MainHand]: null,
          [EquipmentSlot.OffHand]: null,
          [EquipmentSlot.Ring1]: null,
          [EquipmentSlot.Ring2]: null,
        },
      });

      const ctx = makeCtx(world, actor);
      const result = executeWorldAction(ctx, { slot: EquipmentSlot.Head, type: 'unequip' });

      expect(result).toBe('ok');
      expect(world.equipments.get(actor)!.slots[EquipmentSlot.Head]).toBeNull();
      expect(world.inventories.get(actor)!.items).toContain(helm);
    });

    it('returns missing-component without Equipment', () => {
      const world = new World();
      const actor = world.createEntity();
      const ctx = makeCtx(world, actor);

      const result = executeWorldAction(ctx, { slot: EquipmentSlot.Head, type: 'unequip' });

      expect(result).toBe('missing-component');
    });
  });

  describe('useItem', () => {
    it('heals entity when using heal potion', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).fighter({ hp: 5, maxHp: 10 }).renderable().build();
      const potion = world.createEntity();
      world.renderables.set(potion, { name: 'Health Potion', fgColor: '#f00', glyph: '!', renderOrder: 2 });
      world.itemInfos.set(potion, { category: 'consumable', weight: 0 });
      world.itemEffects.set(potion, { effect: { amount: 3, type: 'heal' } });
      world.inventories.set(actor, { items: [potion] });

      const ctx = makeCtx(world, actor);
      const result = executeWorldAction(ctx, { itemIndex: 0, type: 'useItem' });

      expect(result).toBe('ok');
      expect(world.fighters.get(actor)!.hp).toBe(8);
      expect(world.inventories.get(actor)!.items).toHaveLength(0);
    });

    it('returns missing-component without Inventory', () => {
      const world = new World();
      const actor = world.createEntity();
      const ctx = makeCtx(world, actor);

      const result = executeWorldAction(ctx, { itemIndex: 0, type: 'useItem' });

      expect(result).toBe('missing-component');
    });
  });

  describe('descend', () => {
    it('returns invalid when not on stairs', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).renderable().build();
      const ctx = makeCtx(world, actor);

      const result = executeWorldAction(ctx, { type: 'descend' });

      expect(result).toBe('invalid');
    });

    it('returns missing-component without Position', () => {
      const world = new World();
      const actor = world.createEntity();
      const ctx = makeCtx(world, actor);

      const result = executeWorldAction(ctx, { type: 'descend' });

      expect(result).toBe('missing-component');
    });
  });

  describe('entity-agnostic usage', () => {
    it('enemy entity can pick up items', () => {
      const world = new World();
      const enemy = entity(world).at(5, 5).fighter().renderable({ name: 'Goblin' }).ai().build();
      world.inventories.set(enemy, { items: [] });

      const item = world.createEntity();
      world.positions.set(item, { x: 5, y: 5 });
      world.renderables.set(item, { name: 'Gold Coin', fgColor: '#ff0', glyph: '$', renderOrder: 2 });
      world.itemInfos.set(item, { category: 'consumable', weight: 0 });
      world.itemEffects.set(item, { effect: { amount: 0, type: 'heal' } });

      const ctx = makeCtx(world, enemy);
      const result = executeWorldAction(ctx, { type: 'pickup' });

      expect(result).toBe('ok');
      expect(world.inventories.get(enemy)!.items).toContain(item);
    });

    it('enemy entity can equip a weapon', () => {
      const world = new World();
      const enemy = entity(world).at(5, 5).fighter().renderable({ name: 'Orc' }).ai().build();

      const sword = world.createEntity();
      world.renderables.set(sword, { name: 'Rusty Sword', fgColor: '#a86', glyph: '/', renderOrder: 2 });
      world.equippables.set(sword, {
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
          damageSides: 4,
          twoHanded: false,
        },
      });

      world.inventories.set(enemy, { items: [sword] });
      world.equipments.set(enemy, {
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

      const ctx = makeCtx(world, enemy);
      const result = executeWorldAction(ctx, { itemIndex: 0, slot: EquipmentSlot.MainHand, type: 'equipToSlot' });

      expect(result).toBe('ok');
      expect(world.equipments.get(enemy)!.slots[EquipmentSlot.MainHand]).toBe(sword);
    });

    it('enemy without inventory cannot pick up', () => {
      const world = new World();
      const enemy = entity(world).at(5, 5).fighter().renderable().ai().build();

      const item = world.createEntity();
      world.positions.set(item, { x: 5, y: 5 });
      world.itemInfos.set(item, { category: 'consumable', weight: 0 });
      world.itemEffects.set(item, { effect: { amount: 0, type: 'heal' } });

      const ctx = makeCtx(world, enemy);
      const result = executeWorldAction(ctx, { type: 'pickup' });

      expect(result).toBe('missing-component');
    });
  });

  describe('gold pickup', () => {
    it('picks up gold from floor and adds to fighter', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).fighter({ gold: 0 }).renderable().build();
      world.inventories.set(actor, { items: [] });

      const gold = world.createEntity();
      world.positions.set(gold, { x: 5, y: 5 });
      world.renderables.set(gold, { name: '25 Gold', fgColor: '#fd0', glyph: '$', renderOrder: 1 });
      world.goldDrops.set(gold, { amount: 25 });

      const ctx = makeCtx(world, actor);
      const result = executeWorldAction(ctx, { type: 'pickup' });

      expect(result).toBe('ok');
      expect(world.fighters.get(actor)!.gold).toBe(25);
      expect(world.goldDrops.has(gold)).toBe(false);
      expect(world.positions.has(gold)).toBe(false);
    });

    it('accumulates gold across multiple pickups', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).fighter({ gold: 100 }).renderable().build();
      world.inventories.set(actor, { items: [] });

      const gold = world.createEntity();
      world.positions.set(gold, { x: 5, y: 5 });
      world.renderables.set(gold, { name: '50 Gold', fgColor: '#fd0', glyph: '$', renderOrder: 1 });
      world.goldDrops.set(gold, { amount: 50 });

      const ctx = makeCtx(world, actor);
      executeWorldAction(ctx, { type: 'pickup' });

      expect(world.fighters.get(actor)!.gold).toBe(150);
    });

    it('emits GoldPickedUp event', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).fighter({ gold: 10 }).renderable().build();
      world.inventories.set(actor, { items: [] });

      const gold = world.createEntity();
      world.positions.set(gold, { x: 5, y: 5 });
      world.renderables.set(gold, { name: '30 Gold', fgColor: '#fd0', glyph: '$', renderOrder: 1 });
      world.goldDrops.set(gold, { amount: 30 });

      const events: unknown[] = [];
      world.events.on('GoldPickedUp', e => events.push(e));

      const ctx = makeCtx(world, actor);
      executeWorldAction(ctx, { type: 'pickup' });
      world.events.flush();

      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({ amount: 30, totalGold: 40, type: 'GoldPickedUp' });
    });

    it('prioritizes gold over items on same tile', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).fighter({ gold: 0 }).renderable().build();
      world.inventories.set(actor, { items: [] });

      const gold = world.createEntity();
      world.positions.set(gold, { x: 5, y: 5 });
      world.renderables.set(gold, { name: '10 Gold', fgColor: '#fd0', glyph: '$', renderOrder: 1 });
      world.goldDrops.set(gold, { amount: 10 });

      const item = world.createEntity();
      world.positions.set(item, { x: 5, y: 5 });
      world.renderables.set(item, { name: 'Potion', fgColor: '#f0f', glyph: '!', renderOrder: 1 });
      world.itemInfos.set(item, { category: 'consumable', weight: 0 });
      world.itemEffects.set(item, { effect: { amount: 5, type: 'heal' } });

      const ctx = makeCtx(world, actor);
      executeWorldAction(ctx, { type: 'pickup' });

      expect(world.fighters.get(actor)!.gold).toBe(10);
      expect(world.inventories.get(actor)!.items).toHaveLength(0);
      expect(world.itemEffects.has(item)).toBe(true);
    });

    it('returns missing-component without Fighter', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).renderable().build();
      world.inventories.set(actor, { items: [] });

      const gold = world.createEntity();
      world.positions.set(gold, { x: 5, y: 5 });
      world.renderables.set(gold, { name: '10 Gold', fgColor: '#fd0', glyph: '$', renderOrder: 1 });
      world.goldDrops.set(gold, { amount: 10 });

      const ctx = makeCtx(world, actor);
      const result = executeWorldAction(ctx, { type: 'pickup' });

      expect(result).toBe('missing-component');
    });
  });
});
