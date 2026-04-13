import type { System } from '@/types';

export const renderSystem: System = {
  name: 'Render',
  runAfter: ['FOV'],
  run(ctx) {
    const [camId] = ctx.world.cameraTarget;
    const cameraTarget = camId !== undefined ? camId : ctx.playerId;
    ctx.renderer.render(ctx.world, cameraTarget, ctx.map);
  },
};
