import { describe, expect, it } from 'vitest';

import { PositionDef } from '@/components';
import { makeVision, visionIndex } from '@/components/vision';
import { World } from '@/game/world';
import { fovSystem } from '@/systems/fov';
import { createTestContext, createTestMap, entity } from '@/test/helpers';

function setup() {
  const world = new World();
  const map = createTestMap(20, 20);
  const id = entity(world).at(5, 5).build();
  const vision = makeVision(map.width, map.height, 3);
  world.visions.set(id, vision);
  const ctx = createTestContext({ map, playerId: id, world });
  return { id, ctx, map, vision, world };
}

describe('fovSystem change detection', () => {
  it('computes vision on the first pass', () => {
    const { ctx, map, vision } = setup();

    fovSystem.run(ctx);

    expect(vision.visible[visionIndex(map.width, 5, 5)]).toBe(1);
  });

  it('skips perceivers whose position, range and dimensions are unchanged', () => {
    const { ctx, map, vision } = setup();
    fovSystem.run(ctx);
    const center = visionIndex(map.width, 5, 5);
    vision.visible[center] = 0;

    fovSystem.run(ctx);

    expect(vision.visible[center]).toBe(0);
  });

  it('recomputes vision after the perceiver moves', () => {
    const { id, ctx, map, vision, world } = setup();
    fovSystem.run(ctx);

    world.move(PositionDef, id, { x: 10, y: 10 });
    fovSystem.run(ctx);

    expect(vision.visible[visionIndex(map.width, 10, 10)]).toBe(1);
    expect(vision.visible[visionIndex(map.width, 5, 5)]).toBe(0);
  });

  it('recomputes vision after an in-place position write', () => {
    const { id, ctx, map, vision, world } = setup();
    fovSystem.run(ctx);

    const pos = world.positions.get(id)!;
    pos.x = 12;
    pos.y = 12;
    fovSystem.run(ctx);

    expect(vision.visible[visionIndex(map.width, 12, 12)]).toBe(1);
  });
});
