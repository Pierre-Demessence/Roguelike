import type { GameEvent } from '@/types/events';

import { EventBus } from '@pierre/ecs/event-bus';
import { beforeEach, describe, expect, it } from 'vitest';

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
  it('updates playerStatus on TurnCompleted', () => {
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

    events.emit({ turnNumber: 1, type: 'TurnCompleted' });
    events.flush();

    expect(playerStatus.value).not.toBeNull();
    expect(playerStatus.value!.characterName).toBe('Test Hero');
    expect(playerStatus.value!.hp).toBe(15);
    expect(playerStatus.value!.dungeonLevel).toBe(2);
    expect(playerStatus.value!.turnNumber).toBe(4);
  });

  it('flushes dirty log on TurnCompleted', () => {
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

    events.emit({ turnNumber: 1, type: 'TurnCompleted' });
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

    events.emit({ turnNumber: 1, type: 'TurnCompleted' });
    events.flush();

    expect(logMessages.value).toEqual([]);
  });

  it('reads fresh context on each TurnCompleted', () => {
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

    events.emit({ turnNumber: 1, type: 'TurnCompleted' });
    events.flush();
    expect(playerStatus.value!.dungeonLevel).toBe(1);
    expect(playerStatus.value!.turnNumber).toBe(1);

    dungeonLevel = 2;
    turnNumber = 2;
    events.emit({ turnNumber: 2, type: 'TurnCompleted' });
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
