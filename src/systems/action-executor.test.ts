import type { EntityId } from '@/components';
import type { ShieldStats, WeaponStats } from '@/components/equipment';
import type { ActionContext } from '@/systems/action-executor';
import type { GameEvent } from '@/types/events';
import type { TileId } from '@/types/tile';

import { EventBus } from '@pierre/ecs/event-bus';
import { makeSeededRng } from '@pierre/ecs/modules/rng';
import { describe, expect, it } from 'vitest';

import { EquipmentSlot } from '@/components/equipment';
import { World } from '@/game/world';
import { executeWorldAction } from '@/systems/action-executor';
import { constantRng, createTestMap, entity, sequenceRng } from '@/test/helpers';
import { MessageLog } from '@/ui/message-log';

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

function weaponStats(overrides: Partial<WeaponStats> = {}): WeaponStats {
  return {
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
    ...overrides,
  };
}

function shieldStats(overrides: Partial<ShieldStats> = {}): ShieldStats {
  return {
    blockChance: 30,
    blockValue: 2,
    maxBlocksPerTurn: 1,
    ...overrides,
  };
}

function makeCtx(world: World, entityId: EntityId, extras: Partial<ActionContext> = {}): ActionContext {
  return {
    entityId,
    events: new EventBus<GameEvent>(),
    log: new MessageLog(),
    map: createTestMap(),
    rng: makeSeededRng(1),
    world,
    ...extras,
  };
}

/** Equips a ring carrying one +1 attribute enchantment (e.g. 'ofConstitution'). */
function equipEnchantment(world: World, actorId: EntityId, enchantmentId: string): EntityId {
  const ring = world.createEntity();
  world.equippables.set(ring, { enchantmentIds: [enchantmentId], slot: EquipmentSlot.Ring1 });
  const equipment = world.equipments.get(actorId) ?? { slots: emptyEquipmentSlots() };
  equipment.slots[EquipmentSlot.Ring1] = ring;
  world.equipments.set(actorId, equipment);
  return ring;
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
      map.setTile(6, 5, 'basalt_wall' as TileId);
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

    it('emits ItemDropped with the actor, item and name', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).renderable().build();
      const item = world.createEntity();
      world.renderables.set(item, { name: 'Potion', fgColor: '#f00', glyph: '!', renderOrder: 2 });
      world.inventories.set(actor, { items: [item] });
      const ctx = makeCtx(world, actor);
      const dropped: GameEvent[] = [];
      ctx.events.on('ItemDropped', e => dropped.push(e));

      executeWorldAction(ctx, { itemIndex: 0, type: 'dropItem' });
      ctx.events.flush();

      expect(dropped).toEqual([{ entityId: actor, itemId: item, itemName: 'Potion', type: 'ItemDropped' }]);
    });

    it('emits no ItemDropped for an out-of-range index', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).renderable().build();
      world.inventories.set(actor, { items: [] });
      const ctx = makeCtx(world, actor);
      const dropped: GameEvent[] = [];
      ctx.events.on('ItemDropped', e => dropped.push(e));

      executeWorldAction(ctx, { itemIndex: 0, type: 'dropItem' });
      ctx.events.flush();

      expect(dropped).toHaveLength(0);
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

    it('equips a one-handed weapon to the off hand', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).fighter().renderable().build();
      const dagger = world.createEntity();
      world.renderables.set(dagger, { name: 'Iron Dagger', fgColor: '#ccc', glyph: '/', renderOrder: 2 });
      world.equippables.set(dagger, { slot: EquipmentSlot.MainHand, weaponStats: weaponStats({ damageSides: 4 }) });
      world.inventories.set(actor, { items: [dagger] });
      world.equipments.set(actor, { slots: emptyEquipmentSlots() });

      const ctx = makeCtx(world, actor);
      const result = executeWorldAction(ctx, { itemIndex: 0, slot: EquipmentSlot.OffHand, type: 'equipToSlot' });

      expect(result).toBe('ok');
      expect(world.equipments.get(actor)!.slots[EquipmentSlot.OffHand]).toBe(dagger);
      expect(world.inventories.get(actor)!.items).toHaveLength(0);
    });

    it('equips a shield to the main hand', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).fighter().renderable().build();
      const shield = world.createEntity();
      world.renderables.set(shield, { name: 'Buckler', fgColor: '#ccc', glyph: ')', renderOrder: 2 });
      world.equippables.set(shield, { shieldStats: shieldStats(), slot: EquipmentSlot.OffHand });
      world.inventories.set(actor, { items: [shield] });
      world.equipments.set(actor, { slots: emptyEquipmentSlots() });

      const ctx = makeCtx(world, actor);
      const result = executeWorldAction(ctx, { itemIndex: 0, slot: EquipmentSlot.MainHand, type: 'equipToSlot' });

      expect(result).toBe('ok');
      expect(world.equipments.get(actor)!.slots[EquipmentSlot.MainHand]).toBe(shield);
    });

    it('rejects equipping a two-handed weapon directly to off hand', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).fighter().renderable().build();
      const greatsword = world.createEntity();
      world.renderables.set(greatsword, { name: 'Greatsword', fgColor: '#ccc', glyph: '/', renderOrder: 2 });
      world.equippables.set(greatsword, { slot: EquipmentSlot.MainHand, weaponStats: weaponStats({ damageDice: 2, twoHanded: true }) });
      world.inventories.set(actor, { items: [greatsword] });
      world.equipments.set(actor, { slots: emptyEquipmentSlots() });

      const ctx = makeCtx(world, actor);
      const result = executeWorldAction(ctx, { itemIndex: 0, slot: EquipmentSlot.OffHand, type: 'equipToSlot' });

      expect(result).toBe('invalid');
      expect(world.equipments.get(actor)!.slots[EquipmentSlot.OffHand]).toBeNull();
      expect(world.inventories.get(actor)!.items).toContain(greatsword);
    });

    it('equipping an off-hand item unequips a two-handed main-hand weapon', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).fighter().renderable().build();
      const greatsword = world.createEntity();
      const buckler = world.createEntity();
      world.renderables.set(greatsword, { name: 'Greatsword', fgColor: '#ccc', glyph: '/', renderOrder: 2 });
      world.renderables.set(buckler, { name: 'Buckler', fgColor: '#ccc', glyph: ')', renderOrder: 2 });
      world.equippables.set(greatsword, { slot: EquipmentSlot.MainHand, weaponStats: weaponStats({ damageDice: 2, twoHanded: true }) });
      world.equippables.set(buckler, { shieldStats: shieldStats(), slot: EquipmentSlot.OffHand });
      world.inventories.set(actor, { items: [buckler] });
      world.equipments.set(actor, { slots: { ...emptyEquipmentSlots(), [EquipmentSlot.MainHand]: greatsword } });

      const ctx = makeCtx(world, actor);
      const result = executeWorldAction(ctx, { itemIndex: 0, slot: EquipmentSlot.OffHand, type: 'equipToSlot' });

      expect(result).toBe('ok');
      expect(world.equipments.get(actor)!.slots[EquipmentSlot.MainHand]).toBeNull();
      expect(world.equipments.get(actor)!.slots[EquipmentSlot.OffHand]).toBe(buckler);
      expect(world.inventories.get(actor)!.items).toEqual([greatsword]);
    });

    it('preserves missing HP when equipping and unequipping max-HP attribute gear', () => {
      const world = new World();
      const actor = entity(world)
        .at(5, 5)
        .fighter({
          attributes: { agi: 10, con: 11, dex: 10, int: 10, lck: 10, per: 10, str: 10, wil: 10 },
          hp: 5,
          maxHp: 10,
        })
        .renderable()
        .build();
      const hat = world.createEntity();
      world.renderables.set(hat, { name: 'Hat of Constitution', fgColor: '#ccc', glyph: '[', renderOrder: 2 });
      world.equippables.set(hat, { enchantmentIds: ['ofConstitution'], slot: EquipmentSlot.Head });
      world.inventories.set(actor, { items: [hat] });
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
      expect(executeWorldAction(ctx, { itemIndex: 0, slot: EquipmentSlot.Head, type: 'equipToSlot' })).toBe('ok');
      expect(world.fighters.get(actor)!.hp).toBe(6);

      expect(executeWorldAction(ctx, { slot: EquipmentSlot.Head, type: 'unequip' })).toBe('ok');
      expect(world.fighters.get(actor)!.hp).toBe(5);
    });

    it('moves an equipped hand item directly to the other hand', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).fighter().renderable().build();
      const axe = world.createEntity();
      world.renderables.set(axe, { name: 'Axe', fgColor: '#ccc', glyph: '/', renderOrder: 2 });
      world.equippables.set(axe, { slot: EquipmentSlot.MainHand, weaponStats: weaponStats() });
      world.inventories.set(actor, { items: [] });
      world.equipments.set(actor, { slots: { ...emptyEquipmentSlots(), [EquipmentSlot.MainHand]: axe } });

      const ctx = makeCtx(world, actor);
      const result = executeWorldAction(ctx, { fromSlot: EquipmentSlot.MainHand, toSlot: EquipmentSlot.OffHand, type: 'moveEquipment' });

      expect(result).toBe('ok');
      expect(world.equipments.get(actor)!.slots[EquipmentSlot.MainHand]).toBeNull();
      expect(world.equipments.get(actor)!.slots[EquipmentSlot.OffHand]).toBe(axe);
      expect(world.inventories.get(actor)!.items).toEqual([]);
    });

    it('swaps compatible equipped hand items directly', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).fighter().renderable().build();
      const axe = world.createEntity();
      const buckler = world.createEntity();
      world.renderables.set(axe, { name: 'Axe', fgColor: '#ccc', glyph: '/', renderOrder: 2 });
      world.renderables.set(buckler, { name: 'Buckler', fgColor: '#ccc', glyph: ')', renderOrder: 2 });
      world.equippables.set(axe, { slot: EquipmentSlot.MainHand, weaponStats: weaponStats() });
      world.equippables.set(buckler, { shieldStats: shieldStats(), slot: EquipmentSlot.OffHand });
      world.inventories.set(actor, { items: [] });
      world.equipments.set(actor, { slots: { ...emptyEquipmentSlots(), [EquipmentSlot.MainHand]: axe, [EquipmentSlot.OffHand]: buckler } });

      const ctx = makeCtx(world, actor);
      const result = executeWorldAction(ctx, { fromSlot: EquipmentSlot.MainHand, toSlot: EquipmentSlot.OffHand, type: 'moveEquipment' });

      expect(result).toBe('ok');
      expect(world.equipments.get(actor)!.slots[EquipmentSlot.MainHand]).toBe(buckler);
      expect(world.equipments.get(actor)!.slots[EquipmentSlot.OffHand]).toBe(axe);
      expect(world.inventories.get(actor)!.items).toEqual([]);
    });

    it('swaps compatible equipped rings directly', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).fighter().renderable().build();
      const rubyRing = world.createEntity();
      const silverRing = world.createEntity();
      world.renderables.set(rubyRing, { name: 'Ruby Ring', fgColor: '#f44', glyph: '=', renderOrder: 2 });
      world.renderables.set(silverRing, { name: 'Silver Ring', fgColor: '#ccc', glyph: '=', renderOrder: 2 });
      world.equippables.set(rubyRing, { slot: EquipmentSlot.Ring1 });
      world.equippables.set(silverRing, { slot: EquipmentSlot.Ring1 });
      world.inventories.set(actor, { items: [] });
      world.equipments.set(actor, { slots: { ...emptyEquipmentSlots(), [EquipmentSlot.Ring1]: rubyRing, [EquipmentSlot.Ring2]: silverRing } });

      const ctx = makeCtx(world, actor);
      const result = executeWorldAction(ctx, { fromSlot: EquipmentSlot.Ring1, toSlot: EquipmentSlot.Ring2, type: 'moveEquipment' });

      expect(result).toBe('ok');
      expect(world.equipments.get(actor)!.slots[EquipmentSlot.Ring1]).toBe(silverRing);
      expect(world.equipments.get(actor)!.slots[EquipmentSlot.Ring2]).toBe(rubyRing);
      expect(world.inventories.get(actor)!.items).toEqual([]);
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

    function drinkHeal(hp: number, amount: number): number {
      const world = new World();
      // base max HP 10; the +1 CON ring raises the effective max to 11
      const actor = entity(world).at(5, 5).fighter({ hp, maxHp: 10 }).renderable().build();
      equipEnchantment(world, actor, 'ofConstitution');
      const potion = world.createEntity();
      world.renderables.set(potion, { name: 'Health Potion', fgColor: '#f00', glyph: '!', renderOrder: 2 });
      world.itemInfos.set(potion, { category: 'consumable', weight: 0 });
      world.itemEffects.set(potion, { effect: { amount, type: 'heal' } });
      world.inventories.set(actor, { items: [potion] });

      executeWorldAction(makeCtx(world, actor), { itemIndex: 0, type: 'useItem' });
      return world.fighters.get(actor)!.hp;
    }

    it('never lowers HP when already at the effective max (above the base max)', () => {
      expect(drinkHeal(11, 3)).toBe(11);
    });

    it('caps the heal at the effective max HP, not the base max', () => {
      expect(drinkHeal(8, 10)).toBe(11);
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
      const ctx = makeCtx(world, actor);
      ctx.events.on('GoldPickedUp', e => events.push(e));

      executeWorldAction(ctx, { type: 'pickup' });
      ctx.events.flush();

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

  describe('throwItem', () => {
    function addItem(world: World, actorId: EntityId, name = 'Rock'): EntityId {
      const item = world.createEntity();
      world.renderables.set(item, { name, fgColor: '#888', glyph: '*', renderOrder: 2 });
      world.itemInfos.set(item, { category: 'consumable', weight: 1 });
      const inv = world.inventories.get(actorId)!;
      inv.items.push(item);
      return item;
    }

    function collectEvents(events: EventBus<GameEvent>): GameEvent[] {
      const collected: GameEvent[] = [];
      events.on('ItemThrown', e => collected.push(e));
      events.on('DamageTaken', e => collected.push(e));
      events.on('AttackMissed', e => collected.push(e));
      events.on('EntityDied', e => collected.push(e));
      return collected;
    }

    function throwAction(itemIndex: number, tx: number, ty: number) {
      return { itemIndex, targetX: tx, targetY: ty, type: 'throwItem' as const };
    }

    it('throws item to empty tile', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).fighter().renderable().build();
      world.inventories.set(actor, { items: [] });
      const item = addItem(world, actor);
      const ctx = makeCtx(world, actor);
      const events = collectEvents(ctx.events);

      const result = executeWorldAction(ctx, throwAction(0, 8, 5));
      ctx.events.flush();

      expect(result).toBe('ok');
      expect(world.inventories.get(actor)!.items).toHaveLength(0);
      expect(world.positions.get(item)).toBeDefined();
      expect(events.some(e => e.type === 'ItemThrown')).toBe(true);
    });

    it('removes item from inventory', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).fighter().renderable().build();
      world.inventories.set(actor, { items: [] });
      addItem(world, actor, 'Apple');
      const rock = addItem(world, actor, 'Rock');
      addItem(world, actor, 'Gem');
      const ctx = makeCtx(world, actor);

      executeWorldAction(ctx, throwAction(1, 7, 5));

      expect(world.inventories.get(actor)!.items).toHaveLength(2);
      expect(world.inventories.get(actor)!.items).not.toContain(rock);
    });

    it('returns invalid for distance 0', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).fighter().renderable().build();
      world.inventories.set(actor, { items: [] });
      addItem(world, actor);
      const ctx = makeCtx(world, actor);

      const result = executeWorldAction(ctx, throwAction(0, 5, 5));

      expect(result).toBe('invalid');
      expect(world.inventories.get(actor)!.items).toHaveLength(1);
    });

    it('returns invalid for out-of-range target', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).fighter().renderable().build();
      world.inventories.set(actor, { items: [] });
      addItem(world, actor);
      const ctx = makeCtx(world, actor);

      const result = executeWorldAction(ctx, throwAction(0, 18, 5));

      expect(result).toBe('invalid');
      expect(world.inventories.get(actor)!.items).toHaveLength(1);
    });

    it('returns invalid for out-of-bounds item index', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).fighter().renderable().build();
      world.inventories.set(actor, { items: [] });
      addItem(world, actor);
      const ctx = makeCtx(world, actor);

      expect(executeWorldAction(ctx, throwAction(5, 7, 5))).toBe('invalid');
      expect(executeWorldAction(ctx, throwAction(-1, 7, 5))).toBe('invalid');
    });

    it('returns missing-component without inventory', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).fighter().renderable().build();
      const ctx = makeCtx(world, actor);

      expect(executeWorldAction(ctx, throwAction(0, 7, 5))).toBe('missing-component');
    });

    it('returns missing-component without position', () => {
      const world = new World();
      const actor = world.createEntity();
      world.fighters.set(actor, { attributes: { agi: 10, con: 10, dex: 10, int: 10, lck: 10, per: 10, str: 10, wil: 10 }, blocksRemaining: 0, gold: 0, hp: 10, hpRegenAccum: 0, level: 1, maxHp: 10, maxMp: 0, mp: 0, mpRegenAccum: 0, raceId: 'human', statGrowthCarry: {}, xp: 0 });
      world.inventories.set(actor, { items: [] });
      addItem(world, actor);
      const ctx = makeCtx(world, actor);

      expect(executeWorldAction(ctx, throwAction(0, 7, 5))).toBe('missing-component');
    });

    it('returns invalid when no line of sight', () => {
      const world = new World();
      const map = createTestMap();
      map.setTile(7, 5, 'basalt_wall' as TileId);
      const actor = entity(world).at(5, 5).fighter().renderable().build();
      world.inventories.set(actor, { items: [] });
      addItem(world, actor);
      const ctx = makeCtx(world, actor, { map });

      const result = executeWorldAction(ctx, throwAction(0, 9, 5));

      expect(result).toBe('invalid');
      expect(world.inventories.get(actor)!.items).toHaveLength(1);
    });

    it('emits ItemThrown event with correct fields', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).fighter().renderable().build();
      world.inventories.set(actor, { items: [] });
      const item = addItem(world, actor, 'Pebble');
      const ctx = makeCtx(world, actor);
      const events = collectEvents(ctx.events);

      executeWorldAction(ctx, throwAction(0, 7, 5));
      ctx.events.flush();

      const thrown = events.find(e => e.type === 'ItemThrown');
      expect(thrown).toBeDefined();
      if (thrown?.type === 'ItemThrown') {
        expect(thrown.itemName).toBe('Pebble');
        expect(thrown.throwerId).toBe(actor);
        expect(thrown.itemId).toBe(item);
        expect(thrown.targetX).toBe(7);
        expect(thrown.targetY).toBe(5);
      }
    });

    it('writes Threw message to log directly', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).fighter().renderable().build();
      world.inventories.set(actor, { items: [] });
      addItem(world, actor, 'Dagger');
      const log = new MessageLog();
      const ctx = makeCtx(world, actor, { log });

      executeWorldAction(ctx, throwAction(0, 7, 5));

      const throwMsg = log.messages.find(m => m.text.includes('Threw Dagger'));
      expect(throwMsg).toBeDefined();
    });

    it('hitting an enemy emits DamageTaken or AttackMissed', () => {
      const rng = constantRng(0);
      const world = new World();
      const actor = entity(world).at(5, 5).fighter().renderable().build();
      world.players.add(actor);
      world.inventories.set(actor, { items: [] });
      addItem(world, actor, 'Stone');

      const target = entity(world).at(7, 5).fighter().renderable({ name: 'Orc' }).build();
      world.blockers.add(target);

      const ctx = makeCtx(world, actor, { rng });
      const events = collectEvents(ctx.events);

      executeWorldAction(ctx, throwAction(0, 7, 5));
      ctx.events.flush();

      const combat = events.filter(e => e.type === 'DamageTaken' || e.type === 'AttackMissed');
      expect(combat.length).toBeGreaterThanOrEqual(1);
    });

    it('potion effect applied when hitting enemy', () => {
      const rng = constantRng(0);
      const world = new World();
      const actor = entity(world).at(5, 5).fighter().renderable().build();
      world.players.add(actor);
      world.inventories.set(actor, { items: [] });

      const potion = world.createEntity();
      world.renderables.set(potion, { name: 'Healing Potion', fgColor: '#0f0', glyph: '!', renderOrder: 2 });
      world.itemInfos.set(potion, { category: 'consumable', weight: 1 });
      world.itemEffects.set(potion, { effect: { amount: 50, type: 'heal' } });
      world.inventories.get(actor)!.items.push(potion);

      const target = entity(world).at(6, 5).fighter({ hp: 5, maxHp: 20 }).renderable({ name: 'Orc' }).build();
      world.blockers.add(target);

      const log = new MessageLog();
      const ctx = makeCtx(world, actor, { log, rng });

      executeWorldAction(ctx, throwAction(0, 6, 5));

      const healMsg = log.messages.find(m => m.text.includes('heals'));
      expect(healMsg).toBeDefined();
      expect(healMsg!.text).toContain('Healing Potion');
      const orc = world.fighters.get(target)!;
      expect(orc.hp).toBeGreaterThan(5);
    });

    it('log ordering: Threw appears before combat and potion messages', () => {
      const rng = constantRng(0);
      const world = new World();
      const actor = entity(world).at(5, 5).fighter().renderable().build();
      world.players.add(actor);
      world.inventories.set(actor, { items: [] });

      const potion = world.createEntity();
      world.renderables.set(potion, { name: 'Health Potion', fgColor: '#0f0', glyph: '!', renderOrder: 2 });
      world.itemInfos.set(potion, { category: 'consumable', weight: 1 });
      world.itemEffects.set(potion, { effect: { amount: 50, type: 'heal' } });
      world.inventories.get(actor)!.items.push(potion);

      const target = entity(world).at(6, 5).fighter({ hp: 5, maxHp: 20 }).renderable({ name: 'Orc' }).build();
      world.blockers.add(target);

      const log = new MessageLog();
      const ctx = makeCtx(world, actor, { log, rng });

      executeWorldAction(ctx, throwAction(0, 6, 5));

      const threwIdx = log.messages.findIndex(m => m.text.includes('Threw'));
      const healIdx = log.messages.findIndex(m => m.text.includes('heals'));

      expect(threwIdx).toBeGreaterThanOrEqual(0);
      expect(healIdx).toBeGreaterThanOrEqual(0);
      expect(threwIdx).toBeLessThan(healIdx);
    });

    it('throwing last item leaves inventory empty', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).fighter().renderable().build();
      world.inventories.set(actor, { items: [] });
      addItem(world, actor);
      const ctx = makeCtx(world, actor);

      executeWorldAction(ctx, throwAction(0, 7, 5));

      expect(world.inventories.get(actor)!.items).toHaveLength(0);
    });

    it('places item at landing tile when attack misses', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).fighter().renderable().build();
      world.players.add(actor);
      world.inventories.set(actor, { items: [] });
      const item = addItem(world, actor, 'Rock');

      const target = entity(world).at(6, 5).fighter().renderable({ name: 'Orc' }).build();
      world.blockers.add(target);

      const ctx = makeCtx(world, actor);
      executeWorldAction(ctx, throwAction(0, 6, 5));

      // Whether hit or miss, a non-potion item gets a position
      expect(world.positions.has(item)).toBe(true);
    });

    it('potion destroyed on hit — not placed on ground', () => {
      const rng = constantRng(0);
      const world = new World();
      const actor = entity(world).at(5, 5).fighter().renderable().build();
      world.players.add(actor);
      world.inventories.set(actor, { items: [] });

      const potion = world.createEntity();
      world.renderables.set(potion, { name: 'Healing Potion', fgColor: '#0f0', glyph: '!', renderOrder: 2 });
      world.itemInfos.set(potion, { category: 'consumable', weight: 1 });
      world.itemEffects.set(potion, { effect: { amount: 50, type: 'heal' } });
      world.inventories.get(actor)!.items.push(potion);

      const target = entity(world).at(6, 5).fighter({ hp: 5, maxHp: 20 }).renderable({ name: 'Orc' }).build();
      world.blockers.add(target);

      const ctx = makeCtx(world, actor, { rng });
      executeWorldAction(ctx, throwAction(0, 6, 5));

      // Potion should be destroyed, not placed on the ground
      expect(world.renderables.has(potion)).toBe(false);
    });

    describe('thrown healing potion on a target with a +1 CON item (base max 10, effective max 11)', () => {
      function throwPotionAt(targetHp: number): { hpAfter: number; hpAfterImpact: number } {
        const rng = constantRng(0);
        const world = new World();
        const actor = entity(world).at(5, 5).fighter().renderable().build();
        world.players.add(actor);
        world.inventories.set(actor, { items: [] });
        const potion = world.createEntity();
        world.renderables.set(potion, { name: 'Healing Potion', fgColor: '#0f0', glyph: '!', renderOrder: 2 });
        world.itemInfos.set(potion, { category: 'consumable', weight: 1 });
        world.itemEffects.set(potion, { effect: { amount: 50, type: 'heal' } });
        world.inventories.get(actor)!.items.push(potion);

        const target = entity(world).at(6, 5).fighter({ hp: targetHp, maxHp: 10 }).renderable({ name: 'Orc' }).build();
        world.blockers.add(target);
        equipEnchantment(world, target, 'ofConstitution');

        const ctx = makeCtx(world, actor, { rng });
        const events = collectEvents(ctx.events);
        executeWorldAction(ctx, throwAction(0, 6, 5));
        ctx.events.flush();

        const impact = events.find(e => e.type === 'DamageTaken');
        if (impact?.type !== 'DamageTaken')
          throw new Error('expected the thrown potion to hit');
        return { hpAfter: world.fighters.get(target)!.hp, hpAfterImpact: impact.newHp };
      }

      it('caps the heal at the effective max HP, not the base max', () => {
        expect(throwPotionAt(11).hpAfter).toBe(11);
      });

      it('never lowers HP when the target is above its effective max', () => {
        const { hpAfter, hpAfterImpact } = throwPotionAt(14);
        expect(hpAfterImpact).toBeGreaterThan(11);
        expect(hpAfter).toBe(hpAfterImpact);
      });
    });

    it('derives throw range from effective STR (gear included)', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).fighter().renderable().build();
      world.inventories.set(actor, { items: [] });
      equipEnchantment(world, actor, 'ofStrength');
      addItem(world, actor);
      const ctx = makeCtx(world, actor);

      // base range 5 + STR mod 0 would refuse a distance of 6
      expect(executeWorldAction(ctx, throwAction(0, 11, 5))).toBe('ok');
    });

    it('derives landing accuracy from effective DEX (gear included)', () => {
      const rng = constantRng(0.66);
      const world = new World();
      const actor = entity(world).at(5, 5).fighter().renderable().build();
      world.inventories.set(actor, { items: [] });
      equipEnchantment(world, actor, 'ofDexterity');
      addItem(world, actor);
      const ctx = makeCtx(world, actor, { rng });
      const events = collectEvents(ctx.events);

      executeWorldAction(ctx, throwAction(0, 8, 5));
      ctx.events.flush();

      // distance 3: 95 + 3 * DEX mod 1 - 30 = 68 accurate for a roll of 66; base DEX would give 65
      const thrown = events.find(e => e.type === 'ItemThrown');
      expect(thrown?.type === 'ItemThrown' ? thrown.accurate : undefined).toBe(true);
    });

    it('resolves a thrown item against the target with its own accuracy, not the wielded weapon\'s', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).fighter().renderable().build();
      world.players.add(actor);
      world.inventories.set(actor, { items: [] });
      const sword = world.createEntity();
      world.equippables.set(sword, { slot: EquipmentSlot.MainHand, weaponStats: weaponStats({ accuracyBonus: 4 }) });
      world.equipments.set(actor, { slots: { ...emptyEquipmentSlots(), [EquipmentSlot.MainHand]: sword } });
      addItem(world, actor, 'Rock');
      const target = entity(world).at(6, 5).fighter().renderable({ name: 'Orc' }).build();
      world.blockers.add(target);
      const ctx = makeCtx(world, actor, { rng: sequenceRng([0], 0.99) }); // accurate landing, then a miss
      const events = collectEvents(ctx.events);

      executeWorldAction(ctx, throwAction(0, 6, 5));
      ctx.events.flush();

      const miss = events.find(e => e.type === 'AttackMissed');
      expect(miss?.type === 'AttackMissed' ? miss.hitChance : undefined).toBe(50); // accuracy 0, not the sword's +4 (60)
    });

    it('lands an item thrown at a wall on a passable tile before it', () => {
      const rng = constantRng(0);
      const world = new World();
      const map = createTestMap();
      map.setTile(8, 5, 'basalt_wall' as TileId);
      const actor = entity(world).at(5, 5).fighter().renderable().build();
      world.inventories.set(actor, { items: [] });
      const item = addItem(world, actor);
      const ctx = makeCtx(world, actor, { map, rng });

      const result = executeWorldAction(ctx, throwAction(0, 8, 5));

      const landed = world.positions.get(item)!;
      expect(result).toBe('ok');
      expect(map.isBlocked(landed.x, landed.y)).toBe(false);
      expect(landed).toEqual({ x: 7, y: 5 });
    });

    it('lethal throw damage kills target — potion does not revive', () => {
      const rng = constantRng(0);
      const world = new World();
      const actor = entity(world).at(5, 5).fighter({ attributes: { agi: 10, con: 10, dex: 10, int: 10, lck: 10, per: 10, str: 30, wil: 10 } }).renderable().build();
      world.players.add(actor);
      world.inventories.set(actor, { items: [] });

      const potion = world.createEntity();
      world.renderables.set(potion, { name: 'Healing Potion', fgColor: '#0f0', glyph: '!', renderOrder: 2 });
      world.itemInfos.set(potion, { category: 'consumable', weight: 1 });
      world.itemEffects.set(potion, { effect: { amount: 999, type: 'heal' } });
      world.inventories.get(actor)!.items.push(potion);

      const target = entity(world).at(6, 5).fighter({ hp: 1, maxHp: 20 }).renderable({ name: 'Orc' }).build();
      world.blockers.add(target);

      const ctx = makeCtx(world, actor, { rng });
      const events = collectEvents(ctx.events);
      executeWorldAction(ctx, throwAction(0, 6, 5));
      ctx.events.flush();

      const damageEvt = events.find(e => e.type === 'DamageTaken');
      expect(damageEvt).toBeDefined();
      expect(world.dead.has(target)).toBe(true);
      expect(world.fighters.get(actor)!.xp).toBeGreaterThan(0);
    });
  });

  describe('rangedAttack', () => {
    function equipRangedWeapon(world: World, actorId: EntityId, slot: EquipmentSlot, opts: { name?: string; range?: number; falloff?: number; ranged?: boolean; stats?: Partial<WeaponStats> } = {}): EntityId {
      const weapon = world.createEntity();
      world.renderables.set(weapon, {
        name: opts.name ?? 'Hand Crossbow',
        fgColor: '#ccc',
        glyph: '}',
        renderOrder: 2,
        spriteTags: opts.ranged === false ? [] : ['weapon.ranged'],
      });
      world.equippables.set(weapon, {
        slot: EquipmentSlot.MainHand,
        weaponStats: weaponStats({
          accuracyFalloffPerTile: opts.falloff ?? 0,
          range: opts.range ?? 6,
          ...opts.stats,
        }),
      });
      const equipment = world.equipments.get(actorId) ?? { slots: emptyEquipmentSlots() };
      equipment.slots[slot] = weapon;
      world.equipments.set(actorId, equipment);
      return weapon;
    }

    function rangedAction(slot: EquipmentSlot, tx: number, ty: number) {
      return { targetX: tx, targetY: ty, type: 'rangedAttack' as const, weaponSlot: slot };
    }

    function collectCombatEvents(events: EventBus<GameEvent>): GameEvent[] {
      const collected: GameEvent[] = [];
      events.on('ItemThrown', e => collected.push(e));
      events.on('DamageTaken', e => collected.push(e));
      events.on('AttackMissed', e => collected.push(e));
      events.on('EntityDied', e => collected.push(e));
      return collected;
    }

    it('returns invalid when no weapon equipped in slot', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).fighter().renderable().build();
      world.equipments.set(actor, { slots: emptyEquipmentSlots() });
      const ctx = makeCtx(world, actor);

      expect(executeWorldAction(ctx, rangedAction(EquipmentSlot.MainHand, 7, 5))).toBe('invalid');
    });

    it('returns invalid when equipped weapon lacks ranged tag', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).fighter().renderable().build();
      world.equipments.set(actor, { slots: emptyEquipmentSlots() });
      equipRangedWeapon(world, actor, EquipmentSlot.MainHand, { name: 'Long Sword', ranged: false });
      const ctx = makeCtx(world, actor);

      const result = executeWorldAction(ctx, rangedAction(EquipmentSlot.MainHand, 7, 5));

      expect(result).toBe('invalid');
      expect(ctx.log.messages.some(m => m.text.includes('cannot fire'))).toBe(true);
    });

    it('returns invalid when target out of range', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).fighter().renderable().build();
      world.equipments.set(actor, { slots: emptyEquipmentSlots() });
      equipRangedWeapon(world, actor, EquipmentSlot.MainHand, { range: 3 });
      const ctx = makeCtx(world, actor);

      const result = executeWorldAction(ctx, rangedAction(EquipmentSlot.MainHand, 12, 5));

      expect(result).toBe('invalid');
      expect(ctx.log.messages.some(m => m.text.includes('Out of range'))).toBe(true);
    });

    it('returns invalid when no line of sight', () => {
      const world = new World();
      const map = createTestMap();
      map.setTile(7, 5, 'basalt_wall' as TileId);
      const actor = entity(world).at(5, 5).fighter().renderable().build();
      world.equipments.set(actor, { slots: emptyEquipmentSlots() });
      equipRangedWeapon(world, actor, EquipmentSlot.MainHand);
      const ctx = makeCtx(world, actor, { map });

      const result = executeWorldAction(ctx, rangedAction(EquipmentSlot.MainHand, 9, 5));

      expect(result).toBe('invalid');
      expect(ctx.log.messages.some(m => m.text.includes('No line of sight'))).toBe(true);
    });

    it('hits enemy in range and emits ItemThrown', () => {
      const rng = constantRng(0);
      const world = new World();
      const actor = entity(world).at(5, 5).fighter().renderable().build();
      world.players.add(actor);
      world.equipments.set(actor, { slots: emptyEquipmentSlots() });
      equipRangedWeapon(world, actor, EquipmentSlot.MainHand);
      const target = entity(world).at(8, 5).fighter().renderable({ name: 'Orc' }).build();
      world.blockers.add(target);

      const ctx = makeCtx(world, actor, { rng });
      const events = collectCombatEvents(ctx.events);

      const result = executeWorldAction(ctx, rangedAction(EquipmentSlot.MainHand, 8, 5));
      ctx.events.flush();

      expect(result).toBe('ok');
      const thrown = events.find(e => e.type === 'ItemThrown');
      expect(thrown).toBeDefined();
      const combat = events.filter(e => e.type === 'DamageTaken' || e.type === 'AttackMissed');
      expect(combat.length).toBeGreaterThanOrEqual(1);
    });

    it('strict friendly fire: trajectory hits intermediate fighter, not the declared target', () => {
      const rng = constantRng(0);
      const world = new World();
      const actor = entity(world).at(5, 5).fighter().renderable().build();
      world.players.add(actor);
      world.equipments.set(actor, { slots: emptyEquipmentSlots() });
      equipRangedWeapon(world, actor, EquipmentSlot.MainHand);
      const ally = entity(world).at(6, 5).fighter().renderable({ name: 'Ally' }).build();
      world.blockers.add(ally);
      const target = entity(world).at(8, 5).fighter().renderable({ name: 'Orc' }).build();
      world.blockers.add(target);

      const ctx = makeCtx(world, actor, { rng });
      const events = collectCombatEvents(ctx.events);

      executeWorldAction(ctx, rangedAction(EquipmentSlot.MainHand, 8, 5));
      ctx.events.flush();

      const damageEvt = events.find(e => e.type === 'DamageTaken');
      const missEvt = events.find(e => e.type === 'AttackMissed');
      const hitId = damageEvt?.type === 'DamageTaken' ? damageEvt.entityId : missEvt?.type === 'AttackMissed' ? missEvt.defenderId : undefined;
      expect(hitId).toBe(ally);
    });

    function missedHitChances(events: GameEvent[]): number[] {
      return events.flatMap(e => e.type === 'AttackMissed' ? [e.hitChance] : []);
    }

    it('applies per-tile falloff in hit-chance points to the shot', () => {
      const rng = constantRng(0.99);
      const world = new World();
      const actor = entity(world).at(5, 5).fighter().renderable().build();
      world.players.add(actor);
      equipRangedWeapon(world, actor, EquipmentSlot.MainHand, { falloff: 10 });
      const target = entity(world).at(8, 5).fighter().renderable({ name: 'Orc' }).build();
      world.blockers.add(target);
      const ctx = makeCtx(world, actor, { rng });
      const events = collectCombatEvents(ctx.events);

      executeWorldAction(ctx, rangedAction(EquipmentSlot.MainHand, 8, 5));
      ctx.events.flush();

      expect(missedHitChances(events)).toEqual([20]); // 50 - 3 tiles * 10
    });

    it('measures falloff to the fighter actually hit, not the clicked tile', () => {
      const rng = constantRng(0.99);
      const world = new World();
      const actor = entity(world).at(5, 5).fighter().renderable().build();
      world.players.add(actor);
      equipRangedWeapon(world, actor, EquipmentSlot.MainHand, { falloff: 10 });
      const ally = entity(world).at(6, 5).fighter().renderable({ name: 'Ally' }).build();
      world.blockers.add(ally);
      const target = entity(world).at(8, 5).fighter().renderable({ name: 'Orc' }).build();
      world.blockers.add(target);
      const ctx = makeCtx(world, actor, { rng });
      const events = collectCombatEvents(ctx.events);

      executeWorldAction(ctx, rangedAction(EquipmentSlot.MainHand, 8, 5));
      ctx.events.flush();

      expect(missedHitChances(events)).toEqual([40]); // 50 - 1 tile * 10
    });

    it('uses the fired weapon\'s accuracy bonus when it is not the main-hand weapon', () => {
      const rng = constantRng(0.99);
      const world = new World();
      const actor = entity(world).at(5, 5).fighter().renderable().build();
      world.players.add(actor);
      const sword = world.createEntity();
      world.equippables.set(sword, { slot: EquipmentSlot.MainHand, weaponStats: weaponStats({ accuracyBonus: 4 }) });
      world.equipments.set(actor, { slots: { ...emptyEquipmentSlots(), [EquipmentSlot.MainHand]: sword } });
      equipRangedWeapon(world, actor, EquipmentSlot.OffHand, { stats: { accuracyBonus: 0 } });
      const target = entity(world).at(7, 5).fighter().renderable({ name: 'Orc' }).build();
      world.blockers.add(target);
      const ctx = makeCtx(world, actor, { rng });
      const events = collectCombatEvents(ctx.events);

      executeWorldAction(ctx, rangedAction(EquipmentSlot.OffHand, 7, 5));
      ctx.events.flush();

      expect(missedHitChances(events)).toEqual([50]); // not 60 from the sword's +4
    });

    it('adds the DEX modifier to damage, not the STR modifier', () => {
      const rng = constantRng(0);
      const world = new World();
      const actor = entity(world)
        .at(5, 5)
        .fighter({ attributes: { agi: 10, con: 10, dex: 10, int: 10, lck: 10, per: 10, str: 18, wil: 10 } })
        .renderable()
        .build();
      world.players.add(actor);
      equipRangedWeapon(world, actor, EquipmentSlot.MainHand, { stats: { baseCritChance: 0, damageSides: 1 } });
      const target = entity(world).at(7, 5).fighter().renderable({ name: 'Orc' }).build();
      world.blockers.add(target);
      const ctx = makeCtx(world, actor, { rng });
      const events = collectCombatEvents(ctx.events);

      executeWorldAction(ctx, rangedAction(EquipmentSlot.MainHand, 7, 5));
      ctx.events.flush();

      const damage = events.find(e => e.type === 'DamageTaken');
      expect(damage?.type === 'DamageTaken' ? damage.amount : undefined).toBe(1); // 1d1 + DEX mod 0
    });

    it('shot into open space resolves without combat events', () => {
      const world = new World();
      const actor = entity(world).at(5, 5).fighter().renderable().build();
      world.players.add(actor);
      world.equipments.set(actor, { slots: emptyEquipmentSlots() });
      equipRangedWeapon(world, actor, EquipmentSlot.MainHand);
      const ctx = makeCtx(world, actor);
      const events = collectCombatEvents(ctx.events);

      const result = executeWorldAction(ctx, rangedAction(EquipmentSlot.MainHand, 8, 5));
      ctx.events.flush();

      expect(result).toBe('ok');
      expect(events.some(e => e.type === 'ItemThrown')).toBe(true);
      expect(events.filter(e => e.type === 'DamageTaken' || e.type === 'AttackMissed')).toHaveLength(0);
    });
  });
});
