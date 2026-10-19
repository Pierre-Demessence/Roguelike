import type { GameEvent } from '@/types';

import { EventBus } from '@pierre/ecs/event-bus';
import { describe, expect, it } from 'vitest';

import { createTestMap, entity } from '@/test/helpers';

import { createDevToolsApi } from './devtools';
import { World } from './world';

describe('devtools teleportTo', () => {
  // Criterion 17
  it('moves the player through the spatial index', () => {
    const world = new World();
    const map = createTestMap();
    const playerId = entity(world).at(2, 2).tagged('player').build();
    const api = createDevToolsApi(() => ({
      events: new EventBus<GameEvent>(),
      map,
      playerId,
      world,
      jumpToFloor: () => {},
      log: () => {},
      refresh: () => {},
    }));

    api.teleportTo(5, 6);

    expect(world.positions.get(playerId)).toEqual({ x: 5, y: 6 });
    expect(world.spatial.findAt(5, 6, id => id === playerId)).toEqual([playerId]);
    expect(world.spatial.findAt(2, 2, id => id === playerId)).toEqual([]);
  });
});
