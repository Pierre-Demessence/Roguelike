import type { EquipmentSlot } from '@/components/equipment';

import { describe, expect, it } from 'vitest';

import { PositionDef } from '@/components';
import { FighterDef } from '@/components/fighter';
import { creature } from '@/content/builders';
import { World } from '@/game/world';
import { entity } from '@/test/helpers';

describe('world', () => {
  describe('createEntity / destroyEntity', () => {
    it('assigns sequential IDs', () => {
      const world = new World();
      expect(world.createEntity()).toBe(0);
      expect(world.createEntity()).toBe(1);
      expect(world.createEntity()).toBe(2);
    });

    it('removes all components and tags on destroy', () => {
      const world = new World();
      const id = entity(world).at(3, 4).renderable().fighter().tagged('blocker').build();

      world.destroyEntity(id);

      expect(world.positions.has(id)).toBe(false);
      expect(world.renderables.has(id)).toBe(false);
      expect(world.fighters.has(id)).toBe(false);
      expect(world.blockers.has(id)).toBe(false);
    });
  });

  describe('spawn (templates)', () => {
    it('spawns an enemy from a template with position override', () => {
      const world = new World();
      const troll = creature({ id: 'troll', name: 'Troll', aiType: 'basic', raceId: 'troll' });
      const id = world.spawn(troll, { position: { x: 5, y: 5 } });

      expect(world.positions.get(id)).toEqual({ x: 5, y: 5 });
      expect(world.renderables.get(id)?.name).toBe('Troll');
      expect(world.fighters.has(id)).toBe(true);
      expect(world.ais.has(id)).toBe(true);
      expect(world.blockers.has(id)).toBe(true);
    });

    it('throws on unregistered component in overrides', () => {
      const world = new World();
      const template = { name: 'test', components: {} };
      expect(() => world.spawn(template, { nonExistent: {} })).toThrow('not registered');
    });
  });

  describe('spatial index', () => {
    it('tracks positions', () => {
      const world = new World();
      const id = entity(world).at(5, 5).build();

      const cell = world.spatial.getAt(5, 5);
      expect(cell?.has(id)).toBe(true);
    });

    it('updates on move()', () => {
      const world = new World();
      const id = entity(world).at(1, 1).build();

      world.move(PositionDef, id, { x: 3, y: 4 });

      expect(world.spatial.getAt(1, 1)?.has(id) ?? false).toBe(false);
      expect(world.spatial.getAt(3, 4)?.has(id)).toBe(true);
      expect(world.positions.get(id)).toEqual({ x: 3, y: 4 });
    });

    it('removes from spatial on destroy', () => {
      const world = new World();
      const id = entity(world).at(2, 2).build();

      world.destroyEntity(id);

      expect(world.spatial.getAt(2, 2)?.has(id) ?? false).toBe(false);
    });
  });

  describe('query DSL', () => {
    it('returns entities matching component defs', () => {
      const world = new World();
      const a = entity(world).at(1, 1).renderable().fighter().build();
      entity(world).at(2, 2).renderable().build(); // no fighter

      const results = world.query(PositionDef, FighterDef).run();

      expect(results).toHaveLength(1);
      expect(results[0][0]).toBe(a);
    });

    it('filters by required tags with withTag()', () => {
      const world = new World();
      entity(world).at(1, 1).renderable().fighter().tagged('player').build();
      entity(world).at(2, 2).renderable().fighter().build(); // no player tag

      const results = world.query(PositionDef, FighterDef).withTag(world.players).run();

      expect(results).toHaveLength(1);
      expect(results[0][1]).toEqual({ x: 1, y: 1 }); // Position of the player-tagged entity
    });

    it('excludes entities with excluded tags', () => {
      const world = new World();
      const first = entity(world).at(1, 1).renderable().fighter().tagged('blocker').build();
      const alive = entity(world).at(2, 2).renderable().fighter().tagged('blocker').build();
      world.dead.add(first); // mark first as dead

      const results = world.query(PositionDef, FighterDef).without(world.dead).run();

      expect(results).toHaveLength(1);
      expect(results[0][0]).toBe(alive);
    });
  });

  describe('getBlockingAt / getItemsAt', () => {
    it('finds blocking entity at position', () => {
      const world = new World();
      const id = entity(world).at(3, 3).tagged('blocker').build();

      expect(world.getBlockingAt(3, 3)).toBe(id);
      expect(world.getBlockingAt(4, 4)).toBeUndefined();
    });

    it('ignores dead blockers', () => {
      const world = new World();
      entity(world).at(3, 3).tagged('blocker', 'dead').build();

      expect(world.getBlockingAt(3, 3)).toBeUndefined();
    });

    it('finds items at position', () => {
      const world = new World();
      const item1 = world.createEntity();
      world.positions.set(item1, { x: 5, y: 5 });
      world.itemInfos.set(item1, { category: 'consumable', weight: 0 });

      const item2 = world.createEntity();
      world.positions.set(item2, { x: 5, y: 5 });
      world.itemInfos.set(item2, { category: 'equipment', weight: 0 });
      world.equippables.set(item2, { slot: 'mainHand' as EquipmentSlot });

      const found = world.getItemsAt(5, 5);
      expect(found).toHaveLength(2);
      expect(found).toContain(item1);
      expect(found).toContain(item2);
    });
  });

  describe('change detection', () => {
    it('reports a position as changed on set and on move()', () => {
      const world = new World();
      const id = entity(world).at(0, 0).build();
      const changed = world.query(PositionDef).changed(world.positions);

      expect(Array.from(changed, ([e]) => e)).toEqual([id]);
      expect([...changed]).toHaveLength(0);

      world.move(PositionDef, id, { x: 1, y: 1 });
      expect(Array.from(changed, ([e]) => e)).toEqual([id]);
    });
  });
});
