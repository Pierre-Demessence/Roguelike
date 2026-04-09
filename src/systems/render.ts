import type { System } from '../types';

export const renderSystem: System = {
  name: 'Render',
  run(ctx) {
    ctx.renderer.render(ctx.world, ctx.playerId, ctx.map, ctx.log, ctx.dungeonLevel);
  },
};
