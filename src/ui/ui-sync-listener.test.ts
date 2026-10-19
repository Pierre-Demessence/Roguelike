import type { GameEvent } from '@/types/events';

import { EventBus } from '@pierre/ecs/event-bus';
import { beforeEach, describe, expect, it } from 'vitest';

import { EquipmentSlot } from '@/components/equipment';
import { World } from '@/game/world';
import { entity } from '@/test/helpers';
import { MessageLog } from '@/ui/message-log';
import { logMessages, playerStatus } from '@/ui/store';

import {
  buildPlayerStatus,
  computeEntityStatus,
  flushLogSignal,
  registerUiSyncListeners,
} from './ui-sync-listener';

beforeEach(() => {
  playerStatus.value = null;
  logMessages.value = [];
});

describe('computeEntityStatus', () => {
  it('returns null when entity has no renderable', () => {
    const world = new World();
    const id = entity(world).fighter().build();
    expect(computeEntityStatus(world, id)).toBeNull();
  });

  it('returns null when entity has no fighter', () => {
    const world = new World();
    const id = entity(world).renderable().build();
    expect(computeEntityStatus(world, id)).toBeNull();
  });

  it('returns status for entity with renderable + fighter', () => {
    const world = new World();
    const id = entity(world)
      .renderable({ name: 'Goblin', fgColor: '#0f0', glyph: 'g' })
      .fighter({ hp: 5, maxHp: 10 })
      .build();

    const status = computeEntityStatus(world, id);
    expect(status).not.toBeNull();
    expect(status!.name).toBe('Goblin');
    expect(status!.hp).toBe(5);
    expect(status!.maxHp).toBe(10);
    expect(status!.glyph).toBe('g');
    expect(status!.raceName).toBe('Human');
  });
});

describe('buildPlayerStatus', () => {
  it('returns null when entity is missing components', () => {
    const world = new World();
    const id = entity(world).build();
    const result = buildPlayerStatus(world, id, {
      characterName: 'Hero',
      dungeonLevel: 1,
      gameSeconds: 0,
      turnNumber: 0,
    });
    expect(result).toBeNull();
  });

  it('returns full PlayerStatus with character-level fields', () => {
    const world = new World();
    const id = entity(world)
      .renderable({ name: 'Hero' })
      .fighter({ gold: 42, hp: 20, level: 2, maxHp: 20, xp: 35 })
      .build();

    const status = buildPlayerStatus(world, id, {
      characterName: 'Test Hero',
      dungeonLevel: 3,
      gameSeconds: 600,
      turnNumber: 7,
    });

    expect(status).not.toBeNull();
    expect(status!.characterName).toBe('Test Hero');
    expect(status!.dungeonLevel).toBe(3);
    expect(status!.gold).toBe(42);
    expect(status!.xp).toBe(35);
    expect(status!.xpToNextLevel).toBe(150);
    expect(status!.gameTime).toBeTruthy();
    expect(status!.turnNumber).toBe(7);
    expect(status!.inventoryItems).toEqual([]);
    expect(status!.equipment).toBeTruthy();
    expect(status!.equipment.mainHand.name).toBeNull();
  });

  it('includes inventory items', () => {
    const world = new World();
    const playerId = entity(world)
      .renderable({ name: 'Hero' })
      .fighter()
      .build();

    const itemId = world.createEntity();
    world.renderables.set(itemId, {
      name: 'Potion',
      fgColor: '#f00',
      glyph: '!',
      renderOrder: 0,
    });
    world.itemEffects.set(itemId, { effect: { amount: 10, type: 'heal' } });
    world.inventories.set(playerId, { items: [itemId] });

    const status = buildPlayerStatus(world, playerId, {
      characterName: 'Hero',
      dungeonLevel: 1,
      gameSeconds: 0,
      turnNumber: 0,
    });

    expect(status!.inventoryItems).toHaveLength(1);
    expect(status!.inventoryItems[0].name).toBe('Potion');
    expect(status!.inventoryItems[0].glyph).toBe('!');
  });

  it('includes all valid equip slots for one-handed inventory items', () => {
    const world = new World();
    const playerId = entity(world)
      .renderable({ name: 'Hero' })
      .fighter()
      .build();

    const daggerId = world.createEntity();
    world.renderables.set(daggerId, {
      name: 'Dagger',
      fgColor: '#ccc',
      glyph: '/',
      renderOrder: 0,
    });
    world.equippables.set(daggerId, {
      slot: EquipmentSlot.MainHand,
      weaponStats: {
        accuracyBonus: 2,
        armorPenFlat: 0,
        armorPenPercent: 0,
        baseCritChance: 8,
        blockBypass: 30,
        critMultiplier: 1.5,
        damageBonus: 0,
        damageDice: 1,
        damageSides: 4,
        twoHanded: false,
      },
    });
    world.inventories.set(playerId, { items: [daggerId] });

    const status = buildPlayerStatus(world, playerId, {
      characterName: 'Hero',
      dungeonLevel: 1,
      gameSeconds: 0,
      turnNumber: 0,
    });

    expect(status!.inventoryItems[0].equippableSlot).toBe(EquipmentSlot.MainHand);
    expect(status!.inventoryItems[0].equippableSlots).toEqual([EquipmentSlot.MainHand, EquipmentSlot.OffHand]);
  });

  it('reports pooled block capacity for two equipped shields', () => {
    const world = new World();
    const playerId = entity(world)
      .renderable({ name: 'Hero' })
      .fighter()
      .build();
    const bucklerId = world.createEntity();
    const towerShieldId = world.createEntity();
    world.renderables.set(bucklerId, { name: 'Buckler', fgColor: '#ccc', glyph: ')', renderOrder: 0 });
    world.renderables.set(towerShieldId, { name: 'Tower Shield', fgColor: '#ccc', glyph: ')', renderOrder: 0 });
    world.equippables.set(bucklerId, {
      shieldStats: { blockChance: 40, blockValue: 2, maxBlocksPerTurn: 1 },
      slot: EquipmentSlot.OffHand,
    });
    world.equippables.set(towerShieldId, {
      shieldStats: { blockChance: 20, blockValue: 8, maxBlocksPerTurn: 3 },
      slot: EquipmentSlot.OffHand,
    });
    world.equipments.set(playerId, {
      slots: { amulet: null, body: null, cloak: null, feet: null, hands: null, head: null, mainHand: bucklerId, offHand: towerShieldId, ring1: null, ring2: null },
    });

    const status = buildPlayerStatus(world, playerId, {
      characterName: 'Hero',
      dungeonLevel: 1,
      gameSeconds: 0,
      turnNumber: 0,
    });

    expect(status!.maxBlocksPerTurn).toBe(4);
    expect(status!.blockChance).toBe(20);
    expect(status!.blockValue).toBe(8);
  });
});

describe('flushLogSignal', () => {
  it('does nothing when log is not dirty', () => {
    const log = new MessageLog();
    log.add('test message');
    log.dirty = false;

    flushLogSignal(log);
    expect(logMessages.value).toEqual([]);
  });

  it('copies recent messages to signal when dirty', () => {
    const log = new MessageLog();
    log.add('Hello world');
    expect(log.dirty).toBe(true);

    flushLogSignal(log);

    expect(logMessages.value).toHaveLength(1);
    expect(logMessages.value[0].text).toBe('Hello world');
    expect(log.dirty).toBe(false);
  });

  it('propagates stable ids from Message to LogEntry', () => {
    const log = new MessageLog();
    log.add('First');
    log.add('Second');

    flushLogSignal(log);

    expect(logMessages.value[0].id).toBe(0);
    expect(logMessages.value[1].id).toBe(1);
  });

  it('batches multiple messages into one signal update', () => {
    const log = new MessageLog();
    log.add('A');
    log.add('B');
    log.add('C');

    flushLogSignal(log);

    expect(logMessages.value).toHaveLength(3);
    expect(logMessages.value.map(m => m.text)).toEqual(['A', 'B', 'C']);
  });

  it('preserves message properties', () => {
    const log = new MessageLog();
    log.turn = 5;
    log.add('Combat hit', { category: 'combat', color: '#f00', detail: 'crit', importance: 'important' });

    flushLogSignal(log);

    const entry = logMessages.value[0];
    expect(entry.category).toBe('combat');
    expect(entry.color).toBe('#f00');
    expect(entry.importance).toBe('important');
    expect(entry.detail).toBe('crit');
    expect(entry.turn).toBe(5);
  });
});

describe('stable message IDs across flushes', () => {
  it('preserves IDs for existing messages on subsequent flushes', () => {
    const log = new MessageLog();
    log.add('First');
    flushLogSignal(log);
    const firstId = logMessages.value[0].id;

    log.add('Second');
    flushLogSignal(log);

    expect(logMessages.value[0].id).toBe(firstId);
    expect(logMessages.value[1].id).toBe(firstId + 1);
  });
});

describe('registerUiSyncListeners', () => {
  it('updates playerStatus on TickCompleted', () => {
    const world = new World();
    const events = new EventBus<GameEvent>();
    const log = new MessageLog();

    const playerId = entity(world)
      .renderable({ name: 'Hero' })
      .fighter({ hp: 15, maxHp: 20 })
      .build();

    registerUiSyncListeners(events, () => ({
      characterName: 'Test Hero',
      dungeonLevel: 2,
      gameSeconds: 300,
      log,
      playerId,
      turnNumber: 4,
      world,
    }));

    events.emit({ turnNumber: 1, turnSpent: true, type: 'TickCompleted' });
    events.flush();

    expect(playerStatus.value).not.toBeNull();
    expect(playerStatus.value!.characterName).toBe('Test Hero');
    expect(playerStatus.value!.hp).toBe(15);
    expect(playerStatus.value!.dungeonLevel).toBe(2);
    expect(playerStatus.value!.turnNumber).toBe(4);
  });

  it('flushes dirty log on TickCompleted', () => {
    const world = new World();
    const events = new EventBus<GameEvent>();
    const log = new MessageLog();

    const playerId = entity(world)
      .renderable({ name: 'Hero' })
      .fighter()
      .build();

    registerUiSyncListeners(events, () => ({
      characterName: 'Hero',
      dungeonLevel: 1,
      gameSeconds: 0,
      log,
      playerId,
      turnNumber: 1,
      world,
    }));

    log.add('Attack hits!');
    log.add('Enemy dies!');

    events.emit({ turnNumber: 1, turnSpent: true, type: 'TickCompleted' });
    events.flush();

    expect(logMessages.value).toHaveLength(2);
    expect(logMessages.value[0].text).toBe('Attack hits!');
    expect(logMessages.value[1].text).toBe('Enemy dies!');
    expect(log.dirty).toBe(false);
  });

  it('does not flush clean log', () => {
    const world = new World();
    const events = new EventBus<GameEvent>();
    const log = new MessageLog();

    const playerId = entity(world)
      .renderable({ name: 'Hero' })
      .fighter()
      .build();

    registerUiSyncListeners(events, () => ({
      characterName: 'Hero',
      dungeonLevel: 1,
      gameSeconds: 0,
      log,
      playerId,
      turnNumber: 1,
      world,
    }));

    events.emit({ turnNumber: 1, turnSpent: true, type: 'TickCompleted' });
    events.flush();

    expect(logMessages.value).toEqual([]);
  });

  it('reads fresh context on each TickCompleted', () => {
    const world = new World();
    const events = new EventBus<GameEvent>();
    const log = new MessageLog();

    const playerId = entity(world)
      .renderable({ name: 'Hero' })
      .fighter({ hp: 20, maxHp: 20 })
      .build();

    let dungeonLevel = 1;
    let turnNumber = 1;
    registerUiSyncListeners(events, () => ({
      characterName: 'Hero',
      dungeonLevel,
      gameSeconds: 0,
      log,
      playerId,
      turnNumber,
      world,
    }));

    events.emit({ turnNumber: 1, turnSpent: true, type: 'TickCompleted' });
    events.flush();
    expect(playerStatus.value!.dungeonLevel).toBe(1);
    expect(playerStatus.value!.turnNumber).toBe(1);

    dungeonLevel = 2;
    turnNumber = 2;
    events.emit({ turnNumber: 2, turnSpent: true, type: 'TickCompleted' });
    events.flush();
    expect(playerStatus.value!.dungeonLevel).toBe(2);
    expect(playerStatus.value!.turnNumber).toBe(2);
  });
});

describe('messageLog.dirty flag', () => {
  it('starts as false', () => {
    const log = new MessageLog();
    expect(log.dirty).toBe(false);
  });

  it('is set by add()', () => {
    const log = new MessageLog();
    log.add('test');
    expect(log.dirty).toBe(true);
  });

  it('is set by duplicate message count increment', () => {
    const log = new MessageLog();
    log.add('repeated');
    log.dirty = false;
    log.add('repeated');
    expect(log.dirty).toBe(true);
  });

  it('is set by fromJSON()', () => {
    const log = new MessageLog();
    log.add('hello');
    const data = log.toJSON();
    const restored = MessageLog.fromJSON(data);
    expect(restored.dirty).toBe(true);
  });
});
