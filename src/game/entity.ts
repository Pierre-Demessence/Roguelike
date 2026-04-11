import type { World } from './world';
import type { EntityId, Position } from '@/components';
import type { EntityTemplate } from '@/ecs/template';

import { content } from '@/content/registry';

export function spawnItem(world: World, template: EntityTemplate, position: Position): EntityId {
  return world.spawn(template, { positions: { ...position } });
}

export function spawnEnemy(world: World, template: EntityTemplate, position: Position): EntityId {
  return world.spawn(template, { positions: { ...position } });
}

/** Spawn the canonical player entity at position using the default PLAYER_TEMPLATE. */
export function createPlayer(world: World, position: Position): EntityId {
  return world.spawn(content.player, { positions: { ...position } });
}
