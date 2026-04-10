import type { System } from '@/types';

export const renderSystem: System = {
  name: 'Render',
  runAfter: ['FOV'],
  run(ctx) {
    ctx.renderer.render(ctx.world, ctx.playerId, ctx.map);
  },
};
