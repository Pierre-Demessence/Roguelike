// @vitest-environment jsdom
import type { EntityId } from '@/components';
import type { GameEvent } from '@/types/events';

import { EventBus } from '@pierre/ecs/event-bus';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { World } from '@/game/world';
import { entity } from '@/test/helpers';

import { registerInspectListeners } from './inspect';
import { inspectPanelId, itemPanelId, openDynamicPanel, panels, resetLayout } from './panel-manager';
import { inspectedEntities, inspectedItems } from './store';
import { computeEntityStatus } from './ui-sync-listener';

let world: World;
let events: EventBus<GameEvent>;
let off: () => void;

function inspectEntity(id: EntityId): void {
  inspectedEntities.value = new Map(inspectedEntities.value).set(id, computeEntityStatus(world, id)!);
  openDynamicPanel(inspectPanelId(id), {});
}

function inspectItem(id: number): void {
  inspectedItems.value = new Map(inspectedItems.value).set(id, { name: 'Item', fgColor: '#fff' });
  openDynamicPanel(itemPanelId(id), {});
}

function tick(): void {
  events.emit({ turnNumber: 1, turnSpent: true, type: 'TickCompleted' });
  events.flush();
}

beforeEach(() => {
  world = new World();
  events = new EventBus<GameEvent>();
  inspectedEntities.value = new Map();
  inspectedItems.value = new Map();
  resetLayout();
  off = registerInspectListeners(events, () => world);
});

afterEach(() => off());

describe('inspect panels across a floor change', () => {
  it('closes every inspect panel and clears its data when the level changes', () => {
    const goblin = entity(world).renderable({ name: 'Goblin' }).fighter().build();
    inspectEntity(goblin);
    inspectItem(99);

    events.emit({ newLevel: 2, type: 'LevelChanged' });
    events.flush();

    expect(inspectedEntities.value.size).toBe(0);
    expect(inspectedItems.value.size).toBe(0);
    expect(panels.value[inspectPanelId(goblin)]).toBeUndefined();
    expect(panels.value[itemPanelId(99)]).toBeUndefined();
  });

  it('keeps the static panels', () => {
    events.emit({ newLevel: 2, type: 'LevelChanged' });
    events.flush();

    expect(panels.value.inventory).toBeDefined();
  });
});

describe('inspect data after a turn', () => {
  it('refreshes the snapshot from the live entity', () => {
    const goblin = entity(world).renderable({ name: 'Goblin' }).fighter({ hp: 10, maxHp: 10 }).build();
    inspectEntity(goblin);

    world.fighters.get(goblin)!.hp = 3;
    tick();

    expect(inspectedEntities.value.get(goblin)!.hp).toBe(3);
  });

  it('closes the panel of an entity that no longer exists', () => {
    const goblin = entity(world).renderable({ name: 'Goblin' }).fighter().build();
    inspectEntity(goblin);

    world.destroyEntity(goblin);
    tick();

    expect(inspectedEntities.value.has(goblin)).toBe(false);
    expect(panels.value[inspectPanelId(goblin)]).toBeUndefined();
  });

  it('does nothing when nothing is inspected', () => {
    const before = inspectedEntities.value;

    tick();

    expect(inspectedEntities.value).toBe(before);
  });
});

describe('inspect panels of dead or picked-up things', () => {
  it('closes the panel of an entity that died', () => {
    const goblin = entity(world).renderable({ name: 'Goblin' }).fighter().build();
    const hero = entity(world).renderable({ name: 'Hero' }).fighter().build();
    inspectEntity(goblin);

    events.emit({ name: 'Goblin', entityId: goblin, isPlayer: false, killerId: hero, type: 'EntityDied' });
    events.flush();

    expect(inspectedEntities.value.has(goblin)).toBe(false);
    expect(panels.value[inspectPanelId(goblin)]).toBeUndefined();
  });

  it('closes the panel of an item that was picked up', () => {
    const hero = entity(world).renderable({ name: 'Hero' }).fighter().build();
    const sword = entity(world).renderable({ name: 'Sword' }).build();
    inspectItem(sword);

    events.emit({ entityId: hero, itemId: sword, itemName: 'Sword', type: 'ItemPickedUp' });
    events.flush();

    expect(inspectedItems.value.has(sword)).toBe(false);
    expect(panels.value[itemPanelId(sword)]).toBeUndefined();
  });
});
