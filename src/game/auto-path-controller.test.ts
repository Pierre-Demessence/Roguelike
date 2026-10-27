// @vitest-environment jsdom
import type { AutoPathHost } from './auto-path-controller';
import type { EntityId } from '@/components';
import type { GameMap } from '@/map/game-map';
import type { ActionType } from '@/types';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createTestMap, entity, revealAll, setTileVisible } from '@/test/helpers';
import { MessageLog } from '@/ui/message-log';
import { autoPathOverlay } from '@/ui/store';

import { AutoPathController } from './auto-path-controller';
import { World } from './world';

interface Fixture {
  controller: AutoPathController;
  log: MessageLog;
  map: GameMap;
  pickupCalls: number[];
  playerId: EntityId;
  world: World;
}

/**
 * A fully explored open room with the player at (5, 5) and a host whose `pickup`
 * either works (moves the item into the inventory) or is refused (does nothing).
 */
function makeFixture(options: { pickupWorks: boolean }): Fixture {
  const world = new World();
  const map = createTestMap();
  const log = new MessageLog();
  const playerId = entity(world).at(5, 5).renderable().build();
  world.inventories.set(playerId, { items: [] });
  revealAll(world, playerId, map);

  const pickupCalls: number[] = [];
  const host: AutoPathHost = {
    getActiveEntityId: () => playerId,
    getLog: () => log,
    getMap: () => map,
    getPlayerId: () => playerId,
    getState: () => 'playing',
    getVisibleEnemyIds: () => new Set<number>(),
    getWorld: () => world,
    maybeAutoSave: () => {},
    requestRender: () => {},
    runTurn: (action: ActionType | null) => {
      if (action?.type === 'move') {
        const pos = world.positions.get(playerId)!;
        world.positions.set(playerId, { x: pos.x + action.dx, y: pos.y + action.dy });
      }
      else if (action?.type === 'pickup' && action.targetId !== undefined) {
        pickupCalls.push(action.targetId);
        if (options.pickupWorks) {
          world.inventories.get(playerId)!.items.push(action.targetId);
          world.positions.delete(action.targetId);
        }
      }
    },
  };
  return { controller: new AutoPathController(host), log, map, pickupCalls, playerId, world };
}

function placeItem(f: Fixture, x: number, y: number, weight: number): EntityId {
  const id = f.world.createEntity();
  f.world.positions.set(id, { x, y });
  f.world.renderables.set(id, { name: 'Rock', fgColor: '#fff', glyph: '!', renderOrder: 1 });
  f.world.itemInfos.set(id, { category: 'consumable', weight });
  setTileVisible(f.world, f.playerId, f.map, x, y);
  return id;
}

function texts(f: Fixture): string[] {
  return f.log.getRecent(50).map(m => m.text);
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  autoPathOverlay.value = [];
  vi.useRealTimers();
});

describe('autoPathController explore loot', () => {
  it('stops on "Nothing left to explore." after walking to and picking up the last item', () => {
    const f = makeFixture({ pickupWorks: true });
    const item = placeItem(f, 8, 5, 1);

    expect(f.controller.startExplore()).toBe(true);
    vi.advanceTimersByTime(80 * 10);

    expect(f.pickupCalls).toEqual([item]);
    expect(f.world.inventories.get(f.playerId)!.items).toEqual([item]);
    expect(texts(f).at(-1)).toBe('Nothing left to explore.');
    expect(f.controller.isActive).toBe(false);
    expect(autoPathOverlay.value).toHaveLength(0);
  });

  it('picks up an item underfoot at once', () => {
    const f = makeFixture({ pickupWorks: true });
    const item = placeItem(f, 5, 5, 1);

    f.controller.startExplore();

    expect(f.world.inventories.get(f.playerId)!.items).toEqual([item]);
    expect(texts(f).at(-1)).toBe('Nothing left to explore.');
  });

  it('ignores an item whose pickup was refused and ends instead of retrying', () => {
    const f = makeFixture({ pickupWorks: false });
    placeItem(f, 8, 5, 1);

    f.controller.startExplore();
    vi.advanceTimersByTime(80 * 50);

    expect(f.pickupCalls).toHaveLength(1);
    expect(texts(f).at(-1)).toBe('Nothing left to explore.');
    expect(f.controller.isActive).toBe(false);
  });

  it('leaves an item that does not fit, logging it once across restarts', () => {
    const f = makeFixture({ pickupWorks: true });
    placeItem(f, 8, 5, 1000);

    expect(f.controller.startExplore()).toBe(false);
    expect(f.controller.startExplore()).toBe(false);

    expect(f.pickupCalls).toHaveLength(0);
    expect(texts(f).filter(text => text === 'You leave the Rock: too heavy.')).toHaveLength(1);
    expect(texts(f).at(-1)).toBe('Nothing left to explore.');
  });

  it('never walks to an item added to the ignore list', () => {
    const f = makeFixture({ pickupWorks: true });
    const item = placeItem(f, 8, 5, 1);
    f.controller.ignoreItem(item);

    expect(f.controller.startExplore()).toBe(false);

    expect(f.pickupCalls).toHaveLength(0);
  });
});
