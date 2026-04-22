import { describe, expect, it } from 'vitest';

import { World } from '@/game/world';
import { cameraFollowSystem } from '@/systems/camera';
import { createTestContext } from '@/test/helpers';

describe('cameraFollowSystem (roguelike wrapper)', () => {
  it('snaps a freshly-created camera to the CameraTarget position', () => {
    // Regression: on floor change / initial gen, a new World is created and
    // ensureCameraEntity() initializes the camera at (0,0). Without running
    // the follow system before the next render, the render sees a stale
    // camera and the player appears off-screen (black screen).
    const world = new World();
    const cameraId = world.ensureCameraEntity();
    const playerId = world.createEntity();
    world.positions.set(playerId, { x: 25, y: 18 });
    world.cameraTarget.add(playerId);

    const cameraBefore = world.cameras.get(cameraId);
    expect(cameraBefore?.x).toBe(0);
    expect(cameraBefore?.y).toBe(0);

    const ctx = createTestContext({ playerId, world });
    cameraFollowSystem.run(ctx);

    const cameraAfter = world.cameras.get(cameraId);
    expect(cameraAfter?.x).toBe(25);
    expect(cameraAfter?.y).toBe(18);
  });

  it('keeps tracking when the target moves', () => {
    const world = new World();
    const cameraId = world.ensureCameraEntity();
    const playerId = world.createEntity();
    world.positions.set(playerId, { x: 5, y: 5 });
    world.cameraTarget.add(playerId);

    const ctx = createTestContext({ playerId, world });
    cameraFollowSystem.run(ctx);
    expect(world.cameras.get(cameraId)?.x).toBe(5);

    world.positions.set(playerId, { x: 42, y: 17 });
    cameraFollowSystem.run(ctx);
    expect(world.cameras.get(cameraId)?.x).toBe(42);
    expect(world.cameras.get(cameraId)?.y).toBe(17);
  });
});
