import type { World } from './world';
import type { EntityId, Position } from '@/components';
import type { EntityTemplate } from '@/ecs/template';

import { player } from '@/content/builders';

export function spawnItem(world: World, template: EntityTemplate, position: Position): EntityId {
  return world.spawn(template, { positions: { ...position } });
}

export function spawnEnemy(world: World, template: EntityTemplate, position: Position): EntityId {
  return world.spawn(template, { positions: { ...position } });
}

export interface CreatePlayerOptions {
  name: string;
  classId?: string;
  raceId: string;
}

/** Spawn the player entity at position using the given race/class/name. */
export function createPlayer(world: World, position: Position, options: CreatePlayerOptions): EntityId {
  const template = player({ name: options.name, classId: options.classId, raceId: options.raceId });
  return world.spawn(template, { positions: { ...position } });
}
