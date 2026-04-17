import { EventBus } from '@pierre/ecs/event-bus';
import { describe, expect, it, vi } from 'vitest';

import { World } from '@/game/world';
import * as combat from '@/mechanics/combat';
import { processAI } from '@/systems/ai';
import { createTestMap, entity } from '@/test/helpers';

describe('processAI behavior flags', () => {
  function setup(aiOverrides: { canMove?: boolean; canAttack?: boolean } = {}) {
    const world = new World();
    const map = createTestMap(20, 20);

    const player = entity(world).at(5, 5).fighter().renderable().tagged('player', 'blocker').build();
    const enemy = entity(world).at(6, 5).fighter().renderable().ai(aiOverrides).build();
    world.blockers.add(enemy);

    for (let y = 0; y < 20; y++) {
      for (let x = 0; x < 20; x++) {
        map.tiles[y][x].visible = true;
      }
    }

    return { enemy, map, player, world };
  }

  it('attacks when canAttack is undefined (default)', () => {
    const { enemy, map, player, world } = setup();
    const spy = vi.spyOn(combat, 'meleeAttack');

    processAI(world, new EventBus(), enemy, player, map);

    expect(spy).toHaveBeenCalledOnce();
    spy.mockRestore();
  });

  it('does NOT attack when canAttack is false', () => {
    const { enemy, map, player, world } = setup({ canAttack: false });
    const spy = vi.spyOn(combat, 'meleeAttack');

    processAI(world, new EventBus(), enemy, player, map);

    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('moves when canMove is undefined and player is far', () => {
    const world = new World();
    const map = createTestMap(20, 20);

    const player = entity(world).at(10, 5).fighter().renderable().tagged('player').build();
    const enemy = entity(world).at(5, 5).fighter().renderable().ai().build();
    world.blockers.add(enemy);

    for (let y = 0; y < 20; y++) {
      for (let x = 0; x < 20; x++) {
        map.tiles[y][x].visible = true;
      }
    }

    const posBefore = { ...world.positions.get(enemy)! };
    processAI(world, new EventBus(), enemy, player, map);
    const posAfter = world.positions.get(enemy)!;

    expect(posAfter.x).not.toBe(posBefore.x);
  });

  it('does NOT move when canMove is false and player is far', () => {
    const world = new World();
    const map = createTestMap(20, 20);

    const player = entity(world).at(10, 5).fighter().renderable().tagged('player').build();
    const enemy = entity(world).at(5, 5).fighter().renderable().ai({ canMove: false }).build();
    world.blockers.add(enemy);

    for (let y = 0; y < 20; y++) {
      for (let x = 0; x < 20; x++) {
        map.tiles[y][x].visible = true;
      }
    }

    const posBefore = { ...world.positions.get(enemy)! };
    processAI(world, new EventBus(), enemy, player, map);
    const posAfter = world.positions.get(enemy)!;

    expect(posAfter.x).toBe(posBefore.x);
    expect(posAfter.y).toBe(posBefore.y);
  });

  it('stationary hostile: does not move but attacks when adjacent', () => {
    const { enemy, map, player, world } = setup({ canAttack: true, canMove: false });
    const spy = vi.spyOn(combat, 'meleeAttack');

    processAI(world, new EventBus(), enemy, player, map);

    expect(spy).toHaveBeenCalledOnce();
    expect(world.positions.get(enemy)).toEqual({ x: 6, y: 5 });
    spy.mockRestore();
  });

  it('passive entity: does not move or attack', () => {
    const { enemy, map, player, world } = setup({ canAttack: false, canMove: false });
    const spy = vi.spyOn(combat, 'meleeAttack');

    processAI(world, new EventBus(), enemy, player, map);

    expect(spy).not.toHaveBeenCalled();
    expect(world.positions.get(enemy)).toEqual({ x: 6, y: 5 });
    spy.mockRestore();
  });
});
