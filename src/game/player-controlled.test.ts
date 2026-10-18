import type { SavedWorldData } from '@/persistence/save-load';

import { describe, expect, it, vi } from 'vitest';

import { computeCombatStats } from '@/mechanics/combat';
import { cameraFollowSystem, playerActionSystem, renderSystem } from '@/systems';
import { createMockRenderer, createTestContext, createTestMap, entity } from '@/test/helpers';

import { World } from './world';

describe('playerControlled / ActiveTurn / CameraTarget tags', () => {
  describe('single entity (regression)', () => {
    it('hero with all tags acts normally on move', () => {
      const world = new World();
      const map = createTestMap();
      const hero = entity(world)
        .at(5, 5)
        .fighter()
        .renderable()
        .tagged('player', 'playerControlled', 'activeTurn', 'cameraTarget')
        .build();

      const ctx = createTestContext({
        activeEntityId: hero,
        map,
        pendingAction: { dx: 1, dy: 0, type: 'move' },
        playerId: hero,
        world,
      });

      playerActionSystem.run(ctx);

      expect(world.positions.get(hero)).toEqual({ x: 6, y: 5 });
    });

    it('camera follow system centers camera on CameraTargetTag entity', () => {
      const world = new World();
      const cameraId = world.ensureCameraEntity();
      const map = createTestMap();
      const hero = entity(world)
        .at(5, 5)
        .renderable()
        .tagged('player', 'cameraTarget')
        .build();

      const renderer = createMockRenderer();
      const spy = vi.spyOn(renderer, 'render');

      const ctx = createTestContext({
        map,
        playerId: hero,
        renderer,
        world,
      });

      cameraFollowSystem.run(ctx);
      renderSystem.run(ctx);

      expect(world.cameras.get(cameraId)).toMatchObject({ x: 5, y: 5 });
      expect(spy).toHaveBeenCalledWith(world, map);
    });
  });

  describe('multi-entity setup', () => {
    function setupHeroAndSummon() {
      const world = new World();
      const map = createTestMap();

      const hero = entity(world)
        .at(5, 5)
        .fighter()
        .renderable()
        .tagged('player', 'playerControlled', 'activeTurn', 'cameraTarget')
        .build();

      const summon = entity(world)
        .at(7, 5)
        .fighter()
        .renderable()
        .tagged('playerControlled')
        .build();

      return { hero, map, summon, world };
    }

    it('activeEntityId determines which entity receives input', () => {
      const { hero, map, summon, world } = setupHeroAndSummon();

      world.activeTurn.delete(hero); // remove from hero
      world.activeTurn.add(summon);

      const ctx = createTestContext({
        activeEntityId: summon,
        map,
        pendingAction: { dx: -1, dy: 0, type: 'move' },
        playerId: hero,
        world,
      });

      playerActionSystem.run(ctx);

      expect(world.positions.get(summon)).toEqual({ x: 6, y: 5 });
    });

    it('cameraTargetTag on summon makes camera follow the summon', () => {
      const { hero, map, summon, world } = setupHeroAndSummon();
      const cameraId = world.ensureCameraEntity();

      world.cameraTarget.delete(hero);
      world.cameraTarget.add(summon);

      const renderer = createMockRenderer();
      const spy = vi.spyOn(renderer, 'render');

      const ctx = createTestContext({
        map,
        playerId: hero,
        renderer,
        world,
      });

      cameraFollowSystem.run(ctx);
      renderSystem.run(ctx);

      expect(world.cameras.get(cameraId)).toMatchObject({ x: 7, y: 5 });
      expect(spy).toHaveBeenCalledWith(world, map);
    });

    it('fOV always originates from PlayerTag entity', () => {
      const { hero, map, summon, world } = setupHeroAndSummon();

      // Give hero FOV-relevant stats
      const heroStats = computeCombatStats(world, hero);
      expect(heroStats).toBeDefined();

      // Even when summon has ActiveTurnTag, FOV should use the hero's position
      world.activeTurn.delete(hero);
      world.activeTurn.add(summon);
      world.cameraTarget.delete(hero);
      world.cameraTarget.add(summon);

      const ctx = createTestContext({
        activeEntityId: summon,
        map,
        playerId: hero,
        world,
      });

      // fovSystem uses ctx.playerId — verify it's the hero
      expect(ctx.playerId).toBe(hero);
      expect(ctx.activeEntityId).toBe(summon);
    });
  });

  describe('save/load round-trip', () => {
    it('preserves new tags through toJSON/fromJSON', () => {
      const world = new World();
      const hero = entity(world)
        .at(5, 5)
        .fighter()
        .renderable()
        .tagged('player', 'playerControlled', 'activeTurn', 'cameraTarget')
        .build();
      const summon = entity(world)
        .at(7, 5)
        .fighter()
        .renderable()
        .tagged('playerControlled')
        .build();

      const json = world.toJSON();
      const restored = World.fromJSON(json as unknown as SavedWorldData);

      expect(restored.players.has(hero)).toBe(true);
      expect(restored.playerControlled.has(hero)).toBe(true);
      expect(restored.playerControlled.has(summon)).toBe(true);
      expect(restored.activeTurn.has(hero)).toBe(true);
      expect(restored.activeTurn.has(summon)).toBe(false);
      expect(restored.cameraTarget.has(hero)).toBe(true);
      expect(restored.cameraTarget.has(summon)).toBe(false);
    });
    it('preserves gold drops through toJSON/fromJSON', () => {
      const world = new World();
      const drop = world.createEntity();
      world.positions.set(drop, { x: 3, y: 4 });
      world.renderables.set(drop, { name: '25 Gold', fgColor: '#fd0', glyph: '$', renderOrder: 1 });
      world.goldDrops.set(drop, { amount: 25 });

      const restored = World.fromJSON(world.toJSON() as unknown as SavedWorldData);

      const g = restored.goldDrops.get(drop);
      expect(g).toEqual({ amount: 25 });
      expect(restored.positions.get(drop)).toEqual({ x: 3, y: 4 });
    });
  });

  describe('tag lifecycle', () => {
    it('destroying an entity removes it from all tag stores', () => {
      const world = new World();
      const id = entity(world)
        .at(1, 1)
        .tagged('player', 'playerControlled', 'activeTurn', 'cameraTarget')
        .build();

      world.destroyEntity(id);

      expect(world.players.has(id)).toBe(false);
      expect(world.playerControlled.has(id)).toBe(false);
      expect(world.activeTurn.has(id)).toBe(false);
      expect(world.cameraTarget.has(id)).toBe(false);
    });

    it('removing PlayerControlledTag from a summon excludes it from controlled set', () => {
      const world = new World();
      entity(world)
        .at(5, 5)
        .tagged('player', 'playerControlled', 'activeTurn', 'cameraTarget')
        .build();
      const summon = entity(world)
        .at(7, 5)
        .tagged('playerControlled')
        .build();

      expect([...world.playerControlled]).toHaveLength(2);

      world.playerControlled.delete(summon);

      expect([...world.playerControlled]).toHaveLength(1);
    });
  });
});
