import type { System } from '@/types';

/**
 * Renders the world. Camera state is updated by `cameraFollowSystem` earlier
 * in the schedule; the renderer reads `CameraDef` directly from the world.
 */
export const renderSystem: System = {
  name: 'Render',
  runAfter: ['FOV', 'CameraFollow'],
  run(ctx) {
    ctx.renderer.render(ctx.world, ctx.map);
  },
};
